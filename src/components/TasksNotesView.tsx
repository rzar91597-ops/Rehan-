import React, { useState } from 'react';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Search,
  FileText,
} from 'lucide-react';
import type { NoteItem, TaskItem } from '../types/assistant';

interface TasksNotesViewProps {
  tasks: TaskItem[];
  notes: NoteItem[];
  onAddTask: (title: string, priority: TaskItem['priority'], dueLabel?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddNote: (title: string, content: string) => string;
  onUpdateNote: (id: string, title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
}

export function TasksNotesView({
  tasks,
  notes,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: TasksNotesViewProps) {
  const [tab, setTab] = useState<'tasks' | 'notes'>('tasks');
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // New task form
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] =
    useState<TaskItem['priority']>('medium');
  const [newTaskDue, setNewTaskDue] = useState('');

  // Selected note
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    notes[0]?.id ?? null
  );

  const activeNote =
    notes.find((n) => n.id === selectedNoteId) || notes[0] || null;

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTask(
      newTaskTitle.trim(),
      newTaskPriority,
      newTaskDue.trim() || undefined
    );
    setNewTaskTitle('');
    setNewTaskDue('');
  };

  const handleCreateNewNote = () => {
    const id = onAddNote('Untitled Note', '');
    setSelectedNoteId(id);
  };

  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'active' && t.completed) return false;
    if (taskFilter === 'done' && !t.completed) return false;
    if (
      searchQuery.trim() &&
      !t.title.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filteredNotes = notes.filter((n) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  });

  const openCount = tasks.filter((t) => !t.completed).length;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-transparent">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Controls Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-sky-500/20 pb-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-fit">
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                tab === 'tasks'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Tasks · {openCount} open
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                tab === 'notes'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Notes · {notes.length}
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tab === 'tasks' ? 'Filter tasks...' : 'Search notes...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {tab === 'tasks' ? (
          <div className="space-y-6">
            {/* Add Task Form */}
            <form
              onSubmit={handleCreateTask}
              className="flex flex-col sm:flex-row gap-2.5 p-4 rounded-xl bg-white dark:bg-[#09101B]/90 border border-zinc-200 dark:border-sky-500/20"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add a task (or tell Jarvis in chat)..."
                className="flex-1 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-600"
              />
              <input
                type="text"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                placeholder="Due (e.g. Today 6 PM)"
                className="sm:w-44 px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-sky-600"
              />
              <select
                value={newTaskPriority}
                onChange={(e) =>
                  setNewTaskPriority(e.target.value as TaskItem['priority'])
                }
                aria-label="Task priority"
                className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#070B11] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-sky-600"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-medium disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Task</span>
              </button>
            </form>

            {/* Filter Strip */}
            <div className="flex items-center gap-4 text-xs">
              {(['all', 'active', 'done'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTaskFilter(f)}
                  className={`pb-1 font-medium capitalize transition-colors border-b-2 ${
                    taskFilter === f
                      ? 'border-sky-600 dark:border-sky-400 text-zinc-900 dark:text-zinc-100'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {/* Task Table / Rows */}
            {filteredTasks.length === 0 ? (
              <div className="py-16 text-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0E141D]">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No tasks to show
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Add a task above, or ask Jarvis in Chat or Voice to create reminders for you.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0E141D] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      {task.completed ? (
                        <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span
                        className={`text-sm truncate ${
                          task.completed
                            ? 'line-through text-zinc-400 dark:text-zinc-500'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                      {task.dueLabel && (
                        <>
                          <span className="tabular-nums">{task.dueLabel}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span
                        className={`capitalize font-medium ${
                          task.priority === 'high'
                            ? 'text-amber-600 dark:text-amber-400'
                            : ''
                        }`}
                      >
                        {task.priority}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete task ${task.title}`}
                        className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 min-h-[460px]">
            {/* Notes List */}
            <div className="md:col-span-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0E141D] flex flex-col overflow-hidden">
              <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Saved Notes
                </span>
                <button
                  type="button"
                  onClick={handleCreateNewNote}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Note</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {filteredNotes.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No notes yet. Click New Note or ask Jarvis to save a summary.
                  </div>
                ) : (
                  filteredNotes.map((note) => {
                    const isSelected = activeNote?.id === note.id;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => setSelectedNoteId(note.id)}
                        className={`w-full text-left px-3.5 py-3 transition-colors ${
                          isSelected
                            ? 'bg-zinc-100 dark:bg-zinc-800/70'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
                        }`}
                      >
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {note.title || 'Untitled Note'}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                          <span className="tabular-nums">
                            {new Date(note.updatedAt).toLocaleDateString(
                              'en-US',
                              { month: 'short', day: 'numeric' }
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {note.content.slice(0, 48) || 'Empty note'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Active Note Editor */}
            <div className="md:col-span-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0E141D] flex flex-col overflow-hidden">
              {activeNote ? (
                <>
                  <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={activeNote.title}
                      onChange={(e) =>
                        onUpdateNote(
                          activeNote.id,
                          e.target.value,
                          activeNote.content
                        )
                      }
                      placeholder="Note title..."
                      className="flex-1 font-display font-semibold text-base bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteNote(activeNote.id);
                        setSelectedNoteId(null);
                      }}
                      aria-label="Delete note"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    value={activeNote.content}
                    onChange={(e) =>
                      onUpdateNote(
                        activeNote.id,
                        activeNote.title,
                        e.target.value
                      )
                    }
                    placeholder="Write your note here..."
                    className="flex-1 p-4 bg-transparent text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 resize-none focus:outline-none min-h-[340px]"
                  />
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                  <FileText className="w-8 h-8 text-zinc-300 dark:text-zinc-700 mb-3" />
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Select or create a note
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
                    Notes created here or saved by Jarvis during chats are stored right in your workspace.
                  </p>
                  <button
                    type="button"
                    onClick={handleCreateNewNote}
                    className="mt-4 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
                  >
                    Create First Note
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
