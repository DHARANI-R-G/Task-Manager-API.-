"use client";

import { FormEvent, useEffect, useState } from "react";

type Task = {
  id: string;
  title: string;
  done: boolean;
  created_at: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ============================================================
  // GET /tasks
  // Fetch all tasks from the FastAPI backend
  // ============================================================

  async function fetchTasks() {
    try {
      setError("");

      const response = await fetch(`${API_URL}/tasks`);

      if (!response.ok) {
        throw new Error(`Failed to fetch tasks: ${response.status}`);
      }

      const data = await response.json();
      setTasks(data);
    } catch (err) {
      console.error("Error fetching tasks:", err);
      setError("Unable to load tasks.");
    } finally {
      setLoading(false);
    }
  }

  // ============================================================
  // POST /tasks
  // Create a new task
  // ============================================================

  async function createTask(event: FormEvent) {
    event.preventDefault();

    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError("Please enter a task.");
      return;
    }

    try {
      setError("");

      const response = await fetch(`${API_URL}/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: trimmedTitle,
          done: false,
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create task: ${response.status}`);
      }

      setTitle("");

      await fetchTasks();
    } catch (err) {
      console.error("Error creating task:", err);
      setError("Unable to create task.");
    }
  }

  // ============================================================
  // PUT /tasks/{id}
  // Toggle completed / not completed
  // ============================================================

  async function toggleTask(task: Task) {
    try {
      setError("");

      const response = await fetch(`${API_URL}/tasks/${task.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: task.title,
          done: !task.done,
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to update task: ${response.status}`);
      }

      await fetchTasks();
    } catch (err) {
      console.error("Error updating task:", err);
      setError("Unable to update task.");
    }
  }

  // ============================================================
  // Start editing a task
  // This only changes the frontend UI.
  // The PUT request happens when Save is clicked.
  // ============================================================

  function startEditing(task: Task) {
    setEditingId(task.id);
    setEditingTitle(task.title);
    setError("");
  }

  // ============================================================
  // Cancel editing
  // ============================================================

  function cancelEditing() {
    setEditingId(null);
    setEditingTitle("");
  }

  // ============================================================
  // PUT /tasks/{id}
  // Save edited task title
  // ============================================================

  async function saveEdit(task: Task) {
    const trimmedTitle = editingTitle.trim();

    if (!trimmedTitle) {
      setError("Task title cannot be empty.");
      return;
    }

    try {
      setError("");

      const response = await fetch(`${API_URL}/tasks/${task.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: trimmedTitle,
          done: task.done,
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to update task: ${response.status}`);
      }

      setEditingId(null);
      setEditingTitle("");

      await fetchTasks();
    } catch (err) {
      console.error("Error editing task:", err);
      setError("Unable to edit task.");
    }
  }

  // ============================================================
  // DELETE /tasks/{id}
  // Delete a task
  // ============================================================

  async function deleteTask(id: string) {
    try {
      setError("");

      const response = await fetch(`${API_URL}/tasks/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error(`Failed to delete task: ${response.status}`);
      }

      await fetchTasks();
    } catch (err) {
      console.error("Error deleting task:", err);
      setError("Unable to delete task.");
    }
  }

  // ============================================================
  // Load tasks when the page opens
  // ============================================================

  useEffect(() => {
    fetchTasks();
  }, []);

  // ============================================================
  // UI
  // ============================================================

  return (
    <main className="min-h-screen bg-gray-100 px-6 py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-2 text-4xl font-bold text-gray-900">
          Task Manager
        </h1>

        <p className="mb-8 text-gray-600">
          Tasks stored in Google BigQuery
        </p>

        {/* ======================================================
            CREATE TASK FORM
        ====================================================== */}

        <form onSubmit={createTask} className="mb-8 flex gap-3">
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Enter a task..."
            className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Add Task
          </button>
        </form>

        {/* ======================================================
            ERROR MESSAGE
        ====================================================== */}

        {error && (
          <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* ======================================================
            LOADING
        ====================================================== */}

        {loading ? (
          <p className="text-gray-600">Loading tasks...</p>
        ) : tasks.length === 0 ? (
          <div className="rounded-lg bg-white p-6 text-gray-500 shadow">
            No tasks found.
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const isEditing = editingId === task.id;

              return (
                <div
                  key={task.id}
                  className="rounded-lg bg-white p-4 shadow"
                >
                  {isEditing ? (
                    /* ==================================================
                       EDIT MODE
                    ================================================== */

                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(event) =>
                          setEditingTitle(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            saveEdit(task);
                          }

                          if (event.key === "Escape") {
                            cancelEditing();
                          }
                        }}
                        autoFocus
                        className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                      />

                      <button
                        onClick={() => saveEdit(task)}
                        className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
                      >
                        Save
                      </button>

                      <button
                        onClick={cancelEditing}
                        className="rounded-md bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    /* ==================================================
                       NORMAL MODE
                    ================================================== */

                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={task.done}
                          onChange={() => toggleTask(task)}
                          className="h-5 w-5 shrink-0"
                        />

                        <span
                          className={
                            task.done
                              ? "break-words text-gray-400 line-through"
                              : "break-words text-gray-900"
                          }
                        >
                          {task.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => startEditing(task)}
                          className="rounded-md px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => deleteTask(task.id)}
                          className="rounded-md px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}