# llm-memory-platform/README.md

# LLM Memory Platform

This is a full-stack implementation of a personalized curriculum generator that uses a Vector Database to provide long-term memory for an LLM.

## Prerequisites

1.  **NVIDIA GPU:** With the latest drivers installed.
2.  **Docker:** [Install Docker](https://docs.docker.com/engine/install/).
3.  **NVIDIA Container Toolkit:** [Install Instructions](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html). This allows Docker containers to access the GPU.

## Setup & Running

1.  **Clone the repository.**
2.  **Create the data directory:**
    ```bash
    mkdir -p data/chroma
    ```
3.  **Build and start the services:**
    ```bash
    docker-compose up -d --build
    ```
4.  **Download the LLM model:**
    ```bash
    docker exec -it llm-memory-platform-llm-1 ollama pull mistral:instruct
    ```
    *Wait for the model to download. You can check the logs with `docker logs -f llm-memory-platform-llm-1`.*

## Demonstration: The Impact of Memory

We will walk through a scenario showing a user's learning journey and how the system adapts.

**User ID for this demo:** `demo-user-003`

### Step 1: Onboard a User with a Knowledge Gap

We'll create a user who is a frontend developer and explicitly **does not know** about containers.

```bash
curl -X 'POST' \
  'http://localhost:8000/onboard_user' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "user_id": "demo-user-003",
  "company": "NextGen Web Solutions",
  "background": "Frontend developer with experience in JavaScript and React.",
  "skills": [
    "JavaScript",
    "React",
    "CSS"
  ],
  "weaknesses": [
    "Backend development",
    "Databases",
    "Containerization concepts like Docker"
  ],
  "learning_style": "Reading documentation and watching video tutorials"
}'
```

### Step 2: Generate First Curriculum (Before Learning Docker)

Now, let's ask for a **Kubernetes** curriculum. Since the user's memory shows a weakness in containerization, the system should adapt.

```bash
curl -X 'POST' \
  'http://localhost:8000/generate_curriculum' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "user_id": "demo-user-003",
  "topic": "Kubernetes"
}' > curriculum_before.json
```

**What to look for in `curriculum_before.json`:**
*   The curriculum should have a **large, foundational section** at the very beginning dedicated to "Introduction to Containers" and "Docker Fundamentals".
*   The LLM should generate this content because the long-term memory explicitly states "Containerization concepts like Docker" is a weakness.

***Example curriculum_before.json***:
```json
        {
            "title": "Introduction to Kubernetes",
            "order": 0,
            "description": "Overview of Kubernetes and its role in container orchestration.",
            "subsections": [
                {
                    "title": "What is Kubernetes?",
                    "order": 0,
                    "modality": "video",
                    "estimated_time_min": 15,
                    "description": "A brief video introduction to Kubernetes."
                },
                {
                    "title": "Why use Kubernetes?",
                    "order": 1,
                    "modality": "reading",
                    "estimated_time_min": 20,
                    "description": "An article explaining the benefits of using Kubernetes."
                }
            ]
        },
        {
            "title": "Docker Basics for Kubernetes",
            "order": 1,
            "description": "Learn about Docker containers and how they are used in Kubernetes.",
            "subsections": [
                {
                    "title": "Understanding Docker Containers",
                    "order": 0,
                    "modality": "video",
                    "estimated_time_min": 30,
                    "description": "A video tutorial on Docker containers."
                },
                {
                    "title": "Docker Commands for Kubernetes",
                    "order": 1,
                    "modality": "reading",
                    "estimated_time_min": 25,
                    "description": "A guide to essential Docker commands used in Kubernetes."
                }
            ]
        },
```

### Step 3: Update User's Memory (Simulate Learning)

Now, we'll simulate that the user has gone through that foundational module and learned Docker. We update their memory.

```bash
curl -X 'POST' \
  'http://localhost:8000/update_memory' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "user_id": "demo-user-003",
  "completed_topics": [
    "Docker Fundamentals and Containerization Principles",
    "Docker Expertise",
    "Advanced Containerization"
  ]
}'
```


### Step 4: Generate Second Curriculum (After Learning Docker)

We request the *exact same* curriculum again. But now, the user's memory is different.

```bash
curl -X 'POST' \
  'http://localhost:8000/generate_curriculum' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "user_id": "demo-user-003",
  "topic": "Kubernetes"
}' > curriculum_after.json
```

***Example curriculum_after.json***:
```json
        {
            "title": "Kubernetes Fundamentals",
            "order": 0,
            "description": "Learn the basics of Kubernetes and its role in container orchestration.",
            "subsections": [
                {
                    "title": "Introduction to Kubernetes",
                    "order": 0,
                    "modality": "video",
                    "estimated_time_min": 30,
                    "description": "Understand the architecture and components of Kubernetes."
                },
                {
                    "title": "Deploying Applications on Kubernetes",
                    "order": 1,
                    "modality": "hands-on",
                    "estimated_time_min": 60,
                    "description": "Learn how to deploy and manage applications on a Kubernetes cluster."
                }
            ]
        },
        {
            "title": "Kubernetes for Containerized Applications",
            "order": 1,
            "description": "Explore the integration of Kubernetes with containerization technologies like Docker.",
            "subsections": [
                {
                    "title": "Integrating Kubernetes with Docker",
                    "order": 0,
                    "modality": "interactive",
                    "estimated_time_min": 45,
                    "description": "Learn how to use Docker in conjunction with Kubernetes for efficient container orchestration."
                }
            ]
        },
```


### Step 5: Compare the Results

Compare `curriculum_before.json` and `curriculum_after.json`. The difference should be dramatic.

**What to look for in `curriculum_after.json`:**
*   The foundational "Docker Fundamentals" section should be **gone or significantly reduced** to a brief refresher.
*   The curriculum should now start much more quickly with Kubernetes-specific concepts (e.g., Pods, Deployments, Services).
*   The description might even say something like, "Building on your new knowledge of Docker, this curriculum introduces you to Kubernetes."

### Step 6: Using a Detailed, Free-Form Query

Let's ask for a new curriculum, but this time we'll provide specific, short-term context on top of the user's long-term memory.

```bash
curl -X 'POST' \
  'http://localhost:8000/generate_curriculum' \
  -H 'accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
  "user_id": "demo-user-003",
  "topic": "CI/CD Pipelines",
  "details": "I want to focus specifically on GitHub Actions. I only have about 3 hours total for this course. Also, since I am new to backend topics, please make the section on environment variables extra clear."
}' > curriculum_detailed.json
```

**What to look for in `curriculum_detailed.json`:**
*   **Topic Focus:** The content will be centered around "GitHub Actions", not just generic CI/CD.
*   **Time Constraint:** The `estimated_time_min` for all subsections combined should be close to 180 minutes (3 hours).
*   **Specific Request:** There should be a dedicated subsection for "Managing Environment Variables and Secrets" which is explained in simple terms.
*   **Long-Term Memory:** The system still knows the user is a frontend developer, so it might use analogies related to JavaScript build processes (like Webpack or Vite) to explain CI/CD concepts.
