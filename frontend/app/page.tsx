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

  // IDs of tasks that are currently waiting for the backend.
  //
  // Example:
  //
  // temp-123456
  //
  // These tasks are visible in the UI but don't have a real
  // BigQuery ID yet.
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<string>>(
    new Set()
  );

  // ============================================================
  // GET /tasks
  //
  // Fetch all tasks from FastAPI.
  //
  // This happens when the page initially opens.
  // We do NOT call this after every Add/Edit/Delete.
  // ============================================================

  async function fetchTasks() {
    try {
      setError("");

      if (!API_URL) {
        throw new Error("NEXT_PUBLIC_API_URL is not configured.");
      }

      const response = await fetch(`${API_URL}/tasks`);

      if (!response.ok) {
        throw new Error(`Failed to fetch tasks: ${response.status}`);
      }

      const data: Task[] = await response.json();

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
  //
  // Create a new task.
  //
  // OPTIMISTIC UI:
  //
  // 1. Show a temporary task immediately.
  // 2. Send POST request in the background.
  // 3. Replace temporary task with the real task returned
  //    by FastAPI.
  // ============================================================

  async function createTask(event: FormEvent) {
    event.preventDefault();

    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError("Please enter a task.");
      return;
    }

    if (!API_URL) {
      setError("NEXT_PUBLIC_API_URL is not configured.");
      return;
    }

    setError("");

    // ------------------------------------------------------------
    // Create temporary task
    // ------------------------------------------------------------

    const temporaryTask: Task = {
      id: `temp-${Date.now()}-${Math.random()}`,
      title: trimmedTitle,
      done: false,
      created_at: new Date().toISOString(),
    };

    // ------------------------------------------------------------
    // Immediately show task in UI
    // ------------------------------------------------------------

    setTasks((currentTasks) => [
      temporaryTask,
      ...currentTasks,
    ]);

    // Mark this task as waiting for backend.
    setPendingTaskIds((currentIds) => {
      const updatedIds = new Set(currentIds);

      updatedIds.add(temporaryTask.id);

      return updatedIds;
    });

    // Clear input immediately.
    setTitle("");

    try {
      // ----------------------------------------------------------
      // Send real POST request
      // ----------------------------------------------------------

      const response = await fetch(`${API_URL}/tasks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: trimmedTitle,
        }),
      });

      if (!response.ok) {
        throw new Error(
          `Failed to create task: ${response.status}`
        );
      }

      // ----------------------------------------------------------
      // Backend returns the REAL task
      // ----------------------------------------------------------

      const realTask: Task = await response.json();

      // ----------------------------------------------------------
      // Replace temporary task with real task
      // ----------------------------------------------------------

      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task.id === temporaryTask.id
            ? realTask
            : task
        )
      );

      // Task is no longer pending.
      setPendingTaskIds((currentIds) => {
        const updatedIds = new Set(currentIds);

        updatedIds.delete(temporaryTask.id);

        return updatedIds;
      });
    } catch (err) {
      console.error("Error creating task:", err);

      // ----------------------------------------------------------
      // Backend failed.
      //
      // Remove temporary task because it was not saved.
      // ----------------------------------------------------------

      setTasks((currentTasks) =>
        currentTasks.filter(
          (task) => task.id !== temporaryTask.id
        )
      );

      setPendingTaskIds((currentIds) => {
        const updatedIds = new Set(currentIds);

        updatedIds.delete(temporaryTask.id);

        return updatedIds;
      });

      setError("Unable to create task.");
    }
  }

  // ============================================================
  // PUT /tasks/{id}
  //
  // Toggle completed / not completed.
  //
  // OPTIMISTIC UI:
  //
  // Checkbox changes immediately.
  // ============================================================

  async function toggleTask(task: Task) {
    // Don't allow requests for temporary tasks.
    if (pendingTaskIds.has(task.id)) {
      return;
    }

    const oldDone = task.done;
    const newDone = !task.done;

    // ------------------------------------------------------------
    // Immediately update UI
    // ------------------------------------------------------------

    setTasks((currentTasks) =>
      currentTasks.map((currentTask) =>
        currentTask.id === task.id
          ? {
              ...currentTask,
              done: newDone,
            }
          : currentTask
      )
    );

    try {
      setError("");

      if (!API_URL) {
        throw new Error(
          "NEXT_PUBLIC_API_URL is not configured."
        );
      }

      const response = await fetch(
        `${API_URL}/tasks/${task.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: task.title,
            done: newDone,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          `Failed to update task: ${response.status}`
        );
      }

      // Backend returns updated task.
      const updatedTask: Task = await response.json();

      // Synchronize with backend response.
      setTasks((currentTasks) =>
        currentTasks.map((currentTask) =>
          currentTask.id === updatedTask.id
            ? updatedTask
            : currentTask
        )
      );
    } catch (err) {
      console.error("Error updating task:", err);

      // ----------------------------------------------------------
      // Backend failed.
      //
      // Restore previous checkbox state.
      // ----------------------------------------------------------

      setTasks((currentTasks) =>
        currentTasks.map((currentTask) =>
          currentTask.id === task.id
            ? {
                ...currentTask,
                done: oldDone,
              }
            : currentTask
        )
      );

      setError("Unable to update task.");
    }
  }

  // ============================================================
  // Start editing
  //
  // No API request happens here.
  // ============================================================

  function startEditing(task: Task) {
    // Don't allow editing a temporary task.
    if (pendingTaskIds.has(task.id)) {
      return;
    }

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
  //
  // Save edited task title.
  //
  // OPTIMISTIC UI:
  //
  // Title changes immediately.
  // ============================================================

  async function saveEdit(task: Task) {
    const trimmedTitle = editingTitle.trim();

    if (!trimmedTitle) {
      setError("Task title cannot be empty.");
      return;
    }

    if (pendingTaskIds.has(task.id)) {
      return;
    }

    const oldTitle = task.title;

    // ------------------------------------------------------------
    // Immediately update UI
    // ------------------------------------------------------------

    setTasks((currentTasks) =>
      currentTasks.map((currentTask) =>
        currentTask.id === task.id
          ? {
              ...currentTask,
              title: trimmedTitle,
            }
          : currentTask
      )
    );

    // Exit edit mode immediately.
    setEditingId(null);
    setEditingTitle("");

    try {
      setError("");

      if (!API_URL) {
        throw new Error(
          "NEXT_PUBLIC_API_URL is not configured."
        );
      }

      const response = await fetch(
        `${API_URL}/tasks/${task.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: trimmedTitle,
            done: task.done,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          `Failed to update task: ${response.status}`
        );
      }

      // Backend returns updated task.
      const updatedTask: Task = await response.json();

      // Synchronize with backend.
      setTasks((currentTasks) =>
        currentTasks.map((currentTask) =>
          currentTask.id === updatedTask.id
            ? updatedTask
            : currentTask
        )
      );
    } catch (err) {
      console.error("Error editing task:", err);

      // ----------------------------------------------------------
      // Backend failed.
      //
      // Restore previous title.
      // ----------------------------------------------------------

      setTasks((currentTasks) =>
        currentTasks.map((currentTask) =>
          currentTask.id === task.id
            ? {
                ...currentTask,
                title: oldTitle,
              }
            : currentTask
        )
      );

      setError("Unable to edit task.");
    }
  }

  // ============================================================
  // DELETE /tasks/{id}
  //
  // OPTIMISTIC UI:
  //
  // Remove task immediately.
  // ============================================================

  async function deleteTask(id: string) {
    // Don't delete temporary task.
    if (pendingTaskIds.has(id)) {
      return;
    }

    // Save task in case we need to restore it.
    const deletedTask = tasks.find(
      (task) => task.id === id
    );

    // ------------------------------------------------------------
    // Immediately remove from UI
    // ------------------------------------------------------------

    setTasks((currentTasks) =>
      currentTasks.filter((task) => task.id !== id)
    );

    // Exit edit mode if necessary.
    if (editingId === id) {
      setEditingId(null);
      setEditingTitle("");
    }

    try {
      setError("");

      if (!API_URL) {
        throw new Error(
          "NEXT_PUBLIC_API_URL is not configured."
        );
      }

      const response = await fetch(
        `${API_URL}/tasks/${id}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error(
          `Failed to delete task: ${response.status}`
        );
      }

      // DELETE returns 204.
      // No JSON response is expected.
    } catch (err) {
      console.error("Error deleting task:", err);

      // ----------------------------------------------------------
      // Backend failed.
      //
      // Restore the task.
      // ----------------------------------------------------------

      if (deletedTask) {
        setTasks((currentTasks) => {
          const alreadyExists = currentTasks.some(
            (task) => task.id === deletedTask.id
          );

          if (alreadyExists) {
            return currentTasks;
          }

          return [...currentTasks, deletedTask];
        });
      }

      setError("Unable to delete task.");
    }
  }

  // ============================================================
  // Load tasks when page opens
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

        {/* ======================================================
            HEADER
        ====================================================== */}

        <h1 className="mb-2 text-4xl font-bold text-gray-900">
          Task Manager
        </h1>

        <p className="mb-8 text-gray-600">
          Tasks stored in Google BigQuery
        </p>

        {/* ======================================================
            CREATE TASK FORM
        ====================================================== */}

        <form
          onSubmit={createTask}
          className="mb-8 flex gap-3"
        >
          <input
            type="text"
            value={title}
            onChange={(event) =>
              setTitle(event.target.value)
            }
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
          <p className="text-gray-600">
            Loading tasks...
          </p>
        ) : tasks.length === 0 ? (
          <div className="rounded-lg bg-white p-6 text-gray-500 shadow">
            No tasks found.
          </div>
        ) : (
          <div className="space-y-3">

            {/* ==================================================
                TASK LIST
            ================================================== */}

            {tasks.map((task) => {
              const isEditing =
                editingId === task.id;

              const isPending =
                pendingTaskIds.has(task.id);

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
                          setEditingTitle(
                            event.target.value
                          )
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
                        type="button"
                        onClick={() =>
                          saveEdit(task)
                        }
                        className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
                      >
                        Save
                      </button>

                      <button
                        type="button"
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
                          disabled={isPending}
                          onChange={() =>
                            toggleTask(task)
                          }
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

                        {/* ------------------------------------------------
                            Show a small indicator while the task is being
                            saved by the backend.
                        ------------------------------------------------ */}

                        {isPending && (
                          <span className="text-xs text-gray-400">
                            Saving...
                          </span>
                        )}

                      </div>

                      <div className="flex shrink-0 gap-2">

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startEditing(task)
                          }
                          className="rounded-md px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            deleteTask(task.id)
                          }
                          className="rounded-md px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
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