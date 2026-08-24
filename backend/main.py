from datetime import datetime, timezone
from uuid import uuid4

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from google.cloud import bigquery
from pydantic import BaseModel

# ============================================================
# CONFIGURATION
# ============================================================

PROJECT_ID = "intern-task-483106"
DATASET_ID = "taskapp"
TABLE_ID = "tasks"

TABLE_REF = f"{PROJECT_ID}.{DATASET_ID}.{TABLE_ID}"


# ============================================================
# FASTAPI
# ============================================================

app = FastAPI(title="Task Manager API")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://task-manager-gcg4uiojq-rgdharani44-2692.vercel.app",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# BIGQUERY CLIENT
# ============================================================

client = bigquery.Client(project=PROJECT_ID)


# ============================================================
# DATA MODELS
# ============================================================

class TaskCreate(BaseModel):
    title: str


class TaskUpdate(BaseModel):
    title: str | None = None
    done: bool | None = None


class Task(BaseModel):
    id: str
    title: str
    done: bool
    created_at: datetime


# ============================================================
# ROOT
# ============================================================

@app.get("/")
def root():
    return {"message": "Task Manager API is running"}


# ============================================================
# GET ALL TASKS
# ============================================================

@app.get("/tasks", response_model=list[Task])
def get_tasks():

    query = f"""
        SELECT id, title, done, created_at
        FROM `{TABLE_REF}`
        ORDER BY created_at DESC
    """

    query_job = client.query(query)

    rows = query_job.result()

    tasks = []

    for row in rows:
        tasks.append(
            {
                "id": row.id,
                "title": row.title,
                "done": row.done,
                "created_at": row.created_at,
            }
        )

    return tasks


# ============================================================
# GET ONE TASK
# ============================================================

@app.get("/tasks/{task_id}", response_model=Task)
def get_task(task_id: str):

    query = f"""
        SELECT id, title, done, created_at
        FROM `{TABLE_REF}`
        WHERE id = @task_id
        LIMIT 1
    """

    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "task_id",
                "STRING",
                task_id,
            )
        ]
    )

    rows = client.query(
        query,
        job_config=job_config,
    ).result()

    for row in rows:
        return {
            "id": row.id,
            "title": row.title,
            "done": row.done,
            "created_at": row.created_at,
        }

    raise HTTPException(
        status_code=404,
        detail="Task not found",
    )


# ============================================================
# CREATE TASK
# ============================================================

@app.post(
    "/tasks",
    response_model=Task,
    status_code=status.HTTP_201_CREATED,
)
def create_task(task_data: TaskCreate):

    task_id = str(uuid4())

    created_at = datetime.now(timezone.utc)

    query = f"""
        INSERT INTO `{TABLE_REF}`
        (id, title, done, created_at)
        VALUES (
            @id,
            @title,
            @done,
            @created_at
        )
    """

    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "id",
                "STRING",
                task_id,
            ),
            bigquery.ScalarQueryParameter(
                "title",
                "STRING",
                task_data.title,
            ),
            bigquery.ScalarQueryParameter(
                "done",
                "BOOL",
                False,
            ),
            bigquery.ScalarQueryParameter(
                "created_at",
                "TIMESTAMP",
                created_at,
            ),
        ]
    )

    client.query(
        query,
        job_config=job_config,
    ).result()

    return {
        "id": task_id,
        "title": task_data.title,
        "done": False,
        "created_at": created_at,
    }


# ============================================================
# UPDATE TASK
# ============================================================

@app.put(
    "/tasks/{task_id}",
    response_model=Task,
)
def update_task(
    task_id: str,
    task_data: TaskUpdate,
):

    # First check whether the task exists.
    check_query = f"""
        SELECT id, title, done, created_at
        FROM `{TABLE_REF}`
        WHERE id = @task_id
        LIMIT 1
    """

    check_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "task_id",
                "STRING",
                task_id,
            )
        ]
    )

    rows = client.query(
        check_query,
        job_config=check_config,
    ).result()

    existing_task = None

    for row in rows:
        existing_task = {
            "id": row.id,
            "title": row.title,
            "done": row.done,
            "created_at": row.created_at,
        }
        break

    if existing_task is None:
        raise HTTPException(
            status_code=404,
            detail="Task not found",
        )

    # Keep existing values when a field is not supplied.
    new_title = (
        task_data.title
        if task_data.title is not None
        else existing_task["title"]
    )

    new_done = (
        task_data.done
        if task_data.done is not None
        else existing_task["done"]
    )

    update_query = f"""
        UPDATE `{TABLE_REF}`
        SET
            title = @title,
            done = @done
        WHERE id = @task_id
    """

    update_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "title",
                "STRING",
                new_title,
            ),
            bigquery.ScalarQueryParameter(
                "done",
                "BOOL",
                new_done,
            ),
            bigquery.ScalarQueryParameter(
                "task_id",
                "STRING",
                task_id,
            ),
        ]
    )

    client.query(
        update_query,
        job_config=update_config,
    ).result()

    return {
        "id": existing_task["id"],
        "title": new_title,
        "done": new_done,
        "created_at": existing_task["created_at"],
    }


# ============================================================
# DELETE TASK
# ============================================================

@app.delete(
    "/tasks/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_task(task_id: str):

    # Check that the task exists.
    check_query = f"""
        SELECT id
        FROM `{TABLE_REF}`
        WHERE id = @task_id
        LIMIT 1
    """

    check_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "task_id",
                "STRING",
                task_id,
            )
        ]
    )

    rows = client.query(
        check_query,
        job_config=check_config,
    ).result()

    task_exists = any(True for _ in rows)

    if not task_exists:
        raise HTTPException(
            status_code=404,
            detail="Task not found",
        )

    delete_query = f"""
        DELETE FROM `{TABLE_REF}`
        WHERE id = @task_id
    """

    delete_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "task_id",
                "STRING",
                task_id,
            )
        ]
    )

    client.query(
        delete_query,
        job_config=delete_config,
    ).result()

    return