# llm-memory-platform/app/main.py
import os
import json
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional
from fastapi.middleware.cors import CORSMiddleware # Import CORS
from urllib.parse import quote, unquote # Import for safe URL handling
import uuid
from pymongo import MongoClient

os.environ["TOKENIZERS_PARALLELISM"] = "false"

# --- Configuration ---
MEMORY_LIMIT = 50 # Set a memory limit of 50 entries per user
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017/")
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "curriculum_db")
VECTOR_DB_HOST = os.getenv("VECTOR_DB_HOST", "localhost")
VECTOR_DB_PORT = int(os.getenv("VECTOR_DB_PORT", 8001))
OLLAMA_API_URL = os.getenv("OLLAMA_API_URL", "http://localhost:11434")

# --- Database Client Setup ---
client = MongoClient(MONGODB_URI)
db = client[MONGODB_DB_NAME]
conversations_collection = db["conversations"]

app = FastAPI(
    title="LLM Memory Platform",
    description="An API for generating personalized curriculums with long-term memory."
)

# --- Add CORS Middleware ---
# This allows our React frontend (running on localhost:3000) to communicate with the API
origins = [
    "http://localhost",
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


embedding_model = None
chroma_client = None
user_memory_collection = None

@app.on_event("startup")
def startup_event():
    global embedding_model, chroma_client, user_memory_collection
    import chromadb
    from sentence_transformers import SentenceTransformer

    print("Loading embedding model...")
    embedding_model = SentenceTransformer('all-MiniLM-L6-v2', device='cuda')
    print("Embedding model loaded.")

    print(f"Connecting to ChromaDB at {VECTOR_DB_HOST}:{VECTOR_DB_PORT}...")
    chroma_client = chromadb.HttpClient(host=VECTOR_DB_HOST, port=VECTOR_DB_PORT)
    user_memory_collection = chroma_client.get_or_create_collection(name="user_memories")
    print("ChromaDB connection established and collection is ready.")

# --- Pydantic Data Models ---
class ChatMessage(BaseModel):
    sender: str  # 'user' or 'ai'
    text: str

class Conversation(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    userId: str
    curriculum: dict
    chatHistory: List[ChatMessage]

class ConversationMeta(BaseModel):
    id: str
    title: str

class UserProfile(BaseModel):
    user_id: str = Field(..., example="user-no-docker-002")
    company: str = Field(..., example="Tech Innovations Inc.")
    background: str = Field(..., example="Frontend developer with experience in JavaScript and React.")
    skills: List[str] = Field(..., example=["JavaScript", "React", "CSS"])
    weaknesses: List[str] = Field(..., example=["Backend development", "Databases", "Containerization concepts"])
    learning_style: str = Field(..., example="Reading documentation and watching video tutorials")

class MemoryUpdateRequest(BaseModel):
    user_id: str = Field(..., example="user-no-docker-002")
    completed_topics: List[str] = Field(..., example=["Docker Fundamentals", "Introduction to Containers"])

class CurriculumRequest(BaseModel):
    user_id: str = Field(..., example="user-no-docker-002")
    topic: str = Field(..., example="Kubernetes")
    details: Optional[str] = Field(None, example="I only have about 5 hours a week. Can we have a quick refresher on Docker networking?")

class ManualEditRequest(BaseModel):
    user_id: str
    curriculum: dict
    edit_summary: str # A summary of the change, e.g., "Reordered sections"

class ChatInteractionRequest(BaseModel):
    user_id: str
    topic: str
    chat_message: str
    current_curriculum: dict # The current JSON of the curriculum

class IsImportantResponse(BaseModel):
    is_important: bool
    memory_summary: Optional[str] = None

class MemoryItem(BaseModel):
    id: str
    text: str

class MemoryEditRequest(BaseModel):
    new_text: str

# --- Helper Functions ---
def _write_generic_memory(user_id: str, documents: List[str]):
    """
    Generic internal function to write memories, now with a size limit.
    Deletes the oldest memories if the limit is exceeded.
    """
    if not documents: return

    # 1. Get current memory count
    try:
        existing_memories = user_memory_collection.get(where={"user_id": user_id}, include=[]) # Don't need documents, just count
        num_existing = len(existing_memories['ids'])
        num_to_add = len(documents)

        # 2. Check if limit will be exceeded
        if num_existing + num_to_add > MEMORY_LIMIT:
            num_to_delete = (num_existing + num_to_add) - MEMORY_LIMIT
            # The 'get' method returns items, but order is not guaranteed to be chronological.
            # However, for a FIFO-like behavior, deleting the first N items is a stable approach.
            ids_to_delete = existing_memories['ids'][:num_to_delete]
            print(f"Memory limit exceeded. Deleting {len(ids_to_delete)} oldest memories for user {user_id}.")
            if ids_to_delete:
                user_memory_collection.delete(ids=ids_to_delete)

    except Exception as e:
        print(f"Warning: Could not prune memory for user {user_id}. Error: {e}")
        # We proceed anyway, but log the warning.

    # 3. Add the new memories
    try:
        # ... (the rest of the function remains the same as before) ...
        existing_memory = user_memory_collection.get(where={"user_id": user_id}, limit=1)
        company = 'Unknown'
        if existing_memory and existing_memory.get('metadatas'):
             company = existing_memory['metadatas'][0].get('company', 'Unknown')

        metadatas = [{"user_id": user_id, "company": company, "memory_type": "user"} for _ in documents]
        ids = [f"{user_id}_{hash(doc)}" for doc in documents]
        embeddings = embedding_model.encode(documents).tolist()

        user_memory_collection.add(embeddings=embeddings, documents=documents, metadatas=metadatas, ids=ids)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to write new memories: {e}")

def construct_prompt(topic: str, company: str, details: Optional[str], retrieved_memories: list[str]) -> str:
    """Creates the final, detailed prompt for the LLM, including company, details, and a strict JSON example."""
    memory_string = "\n".join(f"- {mem}" for mem in retrieved_memories) if retrieved_memories else "No specific user memories found."

    details_string = ""
    if details:
        details_string = f"""
**USER'S CURRENT REQUEST DETAILS (Short-Term Context):**
The user has provided the following specific details for this request:
"{details}"
You MUST take these details into account with high priority (e.g., time constraints, specific sub-topics).
"""

    return f"""
You are an expert instructional designer creating a personalized learning curriculum.
Your output MUST be a single, valid JSON object and nothing else. Do not add any text, explanation, or markdown formatting before or after the JSON object.

**CONTEXT 1: User's Learning Profile (Long-Term Memory):**
{memory_string}
{details_string}
**TASK:**
Generate a detailed and personalized curriculum for the topic: "{topic}". The curriculum is for a learner from the company "{company}".

**INSTRUCTIONS:**
1.  **Synthesize All Information:** Combine the user's long-term memory profile with their immediate, short-term request details.
2.  **Populate Company Field:** You MUST populate the `company` field in the final JSON with the company name provided above.
3.  **Handle Pre-existing Knowledge:** If the memory indicates the user has completed related topics, make introductory sections more concise.
4.  **Address Weaknesses & Gaps:** If the memory or request mentions a weakness, include a specific section to address it.
5.  **Adapt to Learning Style & Constraints:** Tailor the 'modality' and timing to the user's preferences and constraints.
6.  **Output Format:** The final output must be a single JSON object that strictly follows the structure in the example below.

**JSON OUTPUT STRUCTURE EXAMPLE:**
{{
  "title": "Personalized Curriculum for {topic}",
  "description": "A curriculum for {topic} tailored to the user's background.",
  "company": "{company}",
  "time_limit": 90,
  "sections": [
    {{
      "title": "Section 1 Title",
      "order": 0,
      "description": "...",
      "subsections": [
        {{
          "title": "Subsection 1.1 Title",
          "order": 0,
          "modality": "interactive",
          "estimated_time_min": 15,
          "description": "..."
        }}
      ]
    }}
  ]
}}

**YOUR JSON RESPONSE:**
"""

async def check_if_message_is_important(message: str) -> IsImportantResponse:
    """Uses a meta-LLM call to decide if a chat message should be a permanent memory."""
    prompt = f"""
Analyze the user's message below. The user is talking to an AI to modify a learning curriculum.
Your task is to determine if the message contains a significant decision, a new preference, a direct command to change something, or a core learning goal.
- A simple question like "what is a pod?" is NOT important.
- A direct command like "Rename the first section to 'Intro to Kubernetes'" IS important.
- A preference like "I prefer video lessons" IS important.
- A goal like "Let's focus on security" IS important.

User Message: "{message}"

First, answer with a single word: YES or NO.
Then, on a new line, if you answered YES, provide a one-sentence summary of the user's intent for a memory log.

Example 1:
User Message: "can you tell me more about deployments"
Response:
NO

Example 2:
User Message: "Actually, change the total time limit to 2 hours and focus more on hands-on exercises"
Response:
YES
User expressed a preference for a 2-hour time limit and hands-on exercises.
"""
    payload = {
        "model": "mistral:instruct",
        "prompt": prompt,
        "stream": False
    }
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(f"{OLLAMA_API_URL}/api/generate", json=payload)
        response.raise_for_status()
        llm_response = response.json()['response'].strip().split('\n')

        if llm_response[0].upper().startswith("YES"):
            return IsImportantResponse(is_important=True, memory_summary=llm_response[1] if len(llm_response) > 1 else "User made a significant change.")
        else:
            return IsImportantResponse(is_important=False)
    except Exception:
        # If the meta-call fails, assume it's not important to be safe
        return IsImportantResponse(is_important=False)


# --- API Endpoints ---
@app.get("/memory/{user_id}", response_model=List[MemoryItem])
def get_user_memories(user_id: str):
    """Retrieves all memories for a given user."""
    try:
        memories = user_memory_collection.get(where={"user_id": user_id})
        if not memories or not memories['ids']:
            return []

        # Format the response for the UI
        response = []
        for i, doc_id in enumerate(memories['ids']):
            response.append(MemoryItem(id=doc_id, text=memories['documents'][i]))
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to retrieve memories: {e}")

@app.delete("/memory/{user_id}/{memory_id}", status_code=204)
def delete_user_memory(user_id: str, memory_id: str):
    """Deletes a specific memory entry by its ID."""
    try:
        # The ID might contain characters that were URL encoded, so we decode it.
        decoded_id = unquote(memory_id)
        user_memory_collection.delete(ids=[decoded_id], where={"user_id": user_id})
        return
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete memory: {e}")

@app.post("/onboard_user", status_code=201)
def onboard_user(profile: UserProfile):
    # Onboarding is special as it's the FIRST time we write memories.
    documents = [
        f"User works for company: {profile.company}",
        f"User background: {profile.background}",
        f"User preferred learning style: {profile.learning_style}",
    ]
    documents.extend([f"User has existing knowledge in: {skill}" for skill in profile.skills])
    documents.extend([f"User has a knowledge gap in: {weakness}" for weakness in profile.weaknesses])

    metadatas = [{"user_id": profile.user_id, "company": profile.company, "memory_type": "user"} for _ in documents]
    ids = [f"{profile.user_id}_{hash(doc)}" for doc in documents]
    embeddings = embedding_model.encode(documents).tolist()

    user_memory_collection.add(embeddings=embeddings, documents=documents, metadatas=metadatas, ids=ids)
    return {"status": "success", "user_id": profile.user_id, "memories_stored": len(documents)}

@app.post("/update_memory", status_code=200)
def update_user_memory(request: MemoryUpdateRequest):
    """Updates a user's memory after they have COMPLETED a topic."""
    documents = [f"User has successfully completed a curriculum on: {topic}" for topic in request.completed_topics]
    _write_generic_memory(user_id=request.user_id, documents=documents)
    return {"status": "success", "user_id": request.user_id, "memories_added": len(documents)}

@app.put("/memory/{user_id}/{memory_id}", response_model=MemoryItem)
def edit_user_memory(user_id: str, memory_id: str, request: MemoryEditRequest):
    """Edits a memory. This is a delete-and-add operation."""
    try:
        decoded_id = unquote(memory_id)
        # 1. Delete the old memory
        user_memory_collection.delete(ids=[decoded_id], where={"user_id": user_id})

        # 2. Add the new memory
        new_document = request.new_text
        _write_generic_memory(user_id=user_id, documents=[new_document])

        # We need to return the new item with its new ID
        new_id = f"{user_id}_{hash(new_document)}"
        return MemoryItem(id=new_id, text=new_document)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to edit memory: {e}")

@app.post("/generate_curriculum")
async def generate_curriculum(request: CurriculumRequest):
    query_text = request.topic
    if request.details: query_text += f" - details: {request.details}"
    query_embedding = embedding_model.encode([query_text]).tolist()

    try:
        retrieved_results = user_memory_collection.query(
            query_embeddings=query_embedding,
            n_results=7,
            where={"user_id": request.user_id}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to query vector database: {e}")

    retrieved_memories = retrieved_results["documents"][0]

    # Extract company from the retrieved metadata to pass to the prompt
    company = "Unknown"
    if retrieved_results["metadatas"] and retrieved_results["metadatas"][0]:
        company = retrieved_results["metadatas"][0][0].get("company", "Unknown")

    final_prompt = construct_prompt(request.topic, company, request.details, retrieved_memories)

    payload = {
        "model": "mistral:instruct",
        "prompt": final_prompt,
        "format": "json",
        "stream": False,
        "options": {"temperature": 0.2}
    }

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            response = await client.post(f"{OLLAMA_API_URL}/api/generate", json=payload)
        response.raise_for_status()
        llm_output = response.json()
        generated_json = json.loads(llm_output['response'])
        return generated_json
    except httpx.RequestError as e:
        raise HTTPException(status_code=503, detail=f"Could not connect to LLM service: {e}")
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail=f"LLM did not return valid JSON. Raw response: {llm_output.get('response', 'N/A')}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An unexpected error occurred: {e}")


@app.post("/chat")
async def handle_chat_interaction(request: ChatInteractionRequest):
    """Handles a chat message, potentially updating memory, and regenerates the curriculum."""
    importance = await check_if_message_is_important(request.chat_message)

    if importance.is_important and importance.memory_summary:
        print(f"UPDATING MEMORY from chat for {request.user_id}: {importance.memory_summary}")
        # Use the generic writer with the correct semantic prefix
        documents = [f"User preference from chat: {importance.memory_summary}"]
        _write_generic_memory(user_id=request.user_id, documents=documents)

    curriculum_req = CurriculumRequest(user_id=request.user_id, topic=request.topic, details=request.chat_message)
    new_curriculum = await generate_curriculum(curriculum_req)
    return new_curriculum

@app.post("/save_manual_edit")
async def save_manual_edit(request: ManualEditRequest):
    """Saves a user's explicit preference from a manual edit as a new memory."""
    print(f"SAVING MANUAL EDIT for {request.user_id}: {request.edit_summary}")
    documents = [f"User preference from manual edit: {request.edit_summary}"]
    _write_generic_memory(user_id=request.user_id, documents=documents)
    return {"status": "success", "message": "Manual edits saved and memory updated."}

@app.get("/user/{user_id}", status_code=200)
def check_user_exists(user_id: str):
    """Checks if a user exists in the memory database."""
    try:
        # We query for just one document. If it finds anything, the user exists.
        results = user_memory_collection.get(where={"user_id": user_id}, limit=1)
        if not results or not results['ids']:
            raise HTTPException(status_code=404, detail="User not found.")

        # We don't need to return data, just confirm existence with a 200 OK.
        return {"status": "found", "user_id": user_id}
    except HTTPException as e:
        raise e
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database query failed: {e}")

@app.post("/conversations", response_model=Conversation)
def save_conversation(conversation: Conversation):
    """Saves or updates a full conversation object in MongoDB."""
    try:
        # replace_one with upsert=True is a perfect "save or update" operation.
        conversations_collection.replace_one(
            {"id": conversation.id, "userId": conversation.userId},
            conversation.dict(),
            upsert=True
        )
        return conversation
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save conversation in DB: {e}")

@app.get("/conversations/{user_id}", response_model=List[ConversationMeta])
def get_user_conversations(user_id: str):
    """Lists the metadata (id, title) of all conversations for a user from MongoDB."""
    try:
        # The second argument to find() is a "projection" to only return the fields we need.
        cursor = conversations_collection.find(
            {"userId": user_id},
            {"id": 1, "title": 1, "_id": 0} # 1 means include, 0 means exclude
        )
        return [ConversationMeta(**doc) for doc in cursor]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to list conversations from DB: {e}")

@app.get("/conversations/{user_id}/{conversation_id}", response_model=Conversation)
def get_conversation_details(user_id: str, conversation_id: str):
    """Retrieves the full details of a single conversation from MongoDB."""
    try:
        doc = conversations_collection.find_one(
            {"userId": user_id, "id": conversation_id},
            {"_id": 0} # Exclude MongoDB's internal _id
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return Conversation(**doc)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read conversation from DB: {e}")
