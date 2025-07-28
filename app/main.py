# llm-memory-platform/app/main.py
import os
import json
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional

os.environ["TOKENIZERS_PARALLELISM"] = "false"

VECTOR_DB_HOST = os.getenv("VECTOR_DB_HOST", "localhost")
VECTOR_DB_PORT = int(os.getenv("VECTOR_DB_PORT", 8001))
OLLAMA_API_URL = os.getenv("OLLAMA_API_URL", "http://localhost:11434")

app = FastAPI(
    title="LLM Memory Platform",
    description="An API for generating personalized curriculums with long-term memory."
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

# --- Helper Functions ---
# Note: The chunk_and_prep_data helper is now removed as the logic is more specific in each endpoint.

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

# --- API Endpoints ---
@app.post("/onboard_user", status_code=201)
def onboard_user(profile: UserProfile):
    """Onboards a new user, storing their profile and company info in the memory."""
    documents = [
        f"User works for company: {profile.company}",
        f"User background: {profile.background}",
        f"User preferred learning style: {profile.learning_style}",
    ]
    documents.extend([f"User has existing knowledge in: {skill}" for skill in profile.skills])
    documents.extend([f"User has a knowledge gap in: {weakness}" for weakness in profile.weaknesses])

    # Create metadata that includes both user_id and company for future filtering
    metadatas = [{"user_id": profile.user_id, "company": profile.company, "memory_type": "user"} for _ in documents]
    ids = [f"{profile.user_id}_{hash(doc)}" for doc in documents]

    embeddings = embedding_model.encode(documents).tolist()

    user_memory_collection.add(
        embeddings=embeddings,
        documents=documents,
        metadatas=metadatas,
        ids=ids
    )
    return {"status": "success", "user_id": profile.user_id, "memories_stored": len(documents)}

@app.post("/update_memory", status_code=200)
def update_user_memory(request: MemoryUpdateRequest):
    """Updates a user's memory. Retrieves company info from existing memory to maintain consistency."""
    # To keep metadata consistent, we first need to find out which company this user belongs to.
    try:
        existing_memory = user_memory_collection.get(where={"user_id": request.user_id}, limit=1)
        if not existing_memory or not existing_memory.get('metadatas'):
            raise HTTPException(status_code=404, detail=f"Cannot update memory. User '{request.user_id}' not found.")
        company = existing_memory['metadatas'][0].get('company', 'Unknown') # Get company from the first found memory
    except Exception as e:
         raise HTTPException(status_code=500, detail=f"Could not retrieve existing memory for user '{request.user_id}': {e}")

    documents = [f"User has successfully completed a curriculum on: {topic}" for topic in request.completed_topics]
    if not documents: raise HTTPException(status_code=400, detail="No topics provided for memory update.")

    metadatas = [{"user_id": request.user_id, "company": company, "memory_type": "user"} for _ in documents]
    ids = [f"{request.user_id}_{hash(doc)}" for doc in documents]

    embeddings = embedding_model.encode(documents).tolist()

    user_memory_collection.add(
        embeddings=embeddings,
        documents=documents,
        metadatas=metadatas,
        ids=ids
    )
    return {"status": "success", "user_id": request.user_id, "memories_added": len(documents)}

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
