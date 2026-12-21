import { cancelTaskNotifications } from "@/services/notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "react-native";

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

// REPEAT TYPE
export type RepeatType =
  | "none"
  | "daily"
  | "weekly"
  | "weekdays"
  | "weekends"
  | "custom";

// TODO TYPE
export type Todo = {
  id: string;

  text: string;

  category: string;

  date: string;

  repeat: string;

  history: string[];

  createdAt: string;

  deletedAt?: string;

  completedAt?: string;

  repeatType?: RepeatType;

  repeatDays?: number[];

  repeatIntervalWeeks?: number;

  durationMinutes?: number;

  notificationIds?: string[];
};

export type FocusSession = {
  id: string;

  completedAt: string;

  durationMinutes: number;

  taskId?: string;
};

// CONTEXT TYPE
type TodoContextType = {
  todos: Todo[];

  deletedTodos: Todo[];

  completedTodos: Todo[];

  focusSessions: FocusSession[];

  groupedTodos: Record<string, Todo[]>;

  selectedTask: Todo | null;

  autoStartPomodoro: boolean;

  /** True once the initial AsyncStorage load has completed. */
  isLoaded: boolean;

  addTodo: (
    text: string,
    category: string,
    date: string,
    repeat: string,
    repeatType?: RepeatType,
    repeatDays?: number[],
    repeatIntervalWeeks?: number,
    durationMinutes?: number,
  ) => string;

  updateTodo: (
    id: string,
    text: string,
    category: string,
    date: string,
    repeat: string,
    repeatType?: RepeatType,
    repeatDays?: number[],
    repeatIntervalWeeks?: number,
    durationMinutes?: number,
  ) => void;

  deleteTodo: (id: string) => void;

  completeTodo: (id: string) => void;

  setTaskNotificationIds: (id: string, notificationIds: string[]) => void;

  deleteCategory: (category: string) => void;

  clearHistory: () => void;

  clearCompletedHistory: () => void;

  setSelectedTask: (task: Todo | null) => void;

  setAutoStartPomodoro: (value: boolean) => void;

  recordFocusSession: (durationMinutes: number, taskId?: string) => void;

  resetData: () => void;
};

const TodoContext = createContext<TodoContextType | undefined>(undefined);

export function TodoProvider({ children }: { children: React.ReactNode }) {
  const [todos, setTodos] = useState<Todo[]>([]);

  const [deletedTodos, setDeletedTodos] = useState<Todo[]>([]);

  const [completedTodos, setCompletedTodos] = useState<Todo[]>([]);

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);

  const [selectedTask, setSelectedTask] = useState<Todo | null>(null);

  const [autoStartPomodoro, setAutoStartPomodoro] = useState(false);

  const [isLoaded, setIsLoaded] = useState(false);

  // GROUPED TODOS
  const groupedTodos = useMemo(() => {
    return todos.reduce((groups: Record<string, Todo[]>, todo) => {
      const normalized = todo.category.trim().toLowerCase();

      if (!groups[normalized]) {
        groups[normalized] = [];
      }

      groups[normalized].push(todo);

      return groups;
    }, {});
  }, [todos]);

  // SAVE TODOS
  const saveTodos = useCallback(async () => {
    try {
      await AsyncStorage.setItem("TODOS", JSON.stringify(todos));
    } catch (error) {
      console.log("Save Todo Error", error);
    }
  }, [todos]);

  // SAVE DELETED
  const saveDeletedTodos = useCallback(async () => {
    if (!isLoaded) return;
    try {
      await AsyncStorage.setItem("DELETED_TODOS", JSON.stringify(deletedTodos));
    } catch (error) {
      console.log("Save Deleted Error", error);
    }
  }, [deletedTodos, isLoaded]);

  const saveCompletedTodos = useCallback(async () => {
    if (!isLoaded) return;
    await AsyncStorage.setItem(
      "COMPLETED_TODOS",
      JSON.stringify(completedTodos),
    );
  }, [completedTodos, isLoaded]);

  const saveFocusSessions = useCallback(async () => {
    if (!isLoaded) return;
    await AsyncStorage.setItem("FOCUS_SESSIONS", JSON.stringify(focusSessions));
  }, [focusSessions, isLoaded]);

  // LOAD
  useEffect(() => {
    async function loadData() {
      try {
        const [
          [, savedTodos],
          [, savedDeleted],
          [, savedCompleted],
          [, savedSessions],
        ] = await AsyncStorage.multiGet([
          "TODOS",
          "DELETED_TODOS",
          "COMPLETED_TODOS",
          "FOCUS_SESSIONS",
        ]);

        if (savedTodos) setTodos(JSON.parse(savedTodos));
        if (savedDeleted) setDeletedTodos(JSON.parse(savedDeleted));
        if (savedCompleted) setCompletedTodos(JSON.parse(savedCompleted));
        if (savedSessions) setFocusSessions(JSON.parse(savedSessions));
      } catch (error) {
        console.log("Load Error", error);
      } finally {
        setIsLoaded(true);
      }
    }

    loadData();
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    saveTodos();
  }, [isLoaded, saveTodos]);

  useEffect(() => {
    saveDeletedTodos();
  }, [saveDeletedTodos]);

  useEffect(() => {
    saveCompletedTodos();
  }, [saveCompletedTodos]);

  useEffect(() => {
    saveFocusSessions();
  }, [saveFocusSessions]);

  // ADD TODO
  function addTodo(
    text: string,
    category: string,
    date: string,
    repeat: string,
    repeatType: RepeatType = "none",
    repeatDays: number[] = [],
    repeatIntervalWeeks = 1,
    durationMinutes?: number,
  ): string {
    const cleanCategory = category.trim();

    const formattedCategory =
      cleanCategory.charAt(0).toUpperCase() +
      cleanCategory.slice(1).toLowerCase();

    const newTodo: Todo = {
      id: Date.now().toString(),

      text: text.trim(),

      category: formattedCategory,

      date,

      repeat,

      repeatType,

      repeatDays,

      repeatIntervalWeeks,

      durationMinutes,

      history: [],

      createdAt: new Date().toISOString(),
    };

    setTodos((prev) => [newTodo, ...prev]);
    return newTodo.id;
  }

  // UPDATE TODO
  function updateTodo(
    id: string,
    text: string,
    category: string,
    date: string,
    repeat: string,
    repeatType?: RepeatType,
    repeatDays?: number[],
    repeatIntervalWeeks?: number,
    durationMinutes?: number,
  ) {
    const cleanCategory = category.trim();

    const formattedCategory =
      cleanCategory.charAt(0).toUpperCase() +
      cleanCategory.slice(1).toLowerCase();

    setTodos((prev) =>
      prev.map((todo) => {
        if (todo.id === id) {
          return {
            ...todo,

            text: text.trim(),

            category: formattedCategory,

            date,

            repeat,

            repeatType: repeatType ?? todo.repeatType,

            repeatDays: repeatDays ?? todo.repeatDays,

            repeatIntervalWeeks:
              repeatIntervalWeeks ?? todo.repeatIntervalWeeks,

            durationMinutes: durationMinutes ?? todo.durationMinutes,

            history: [...todo.history, todo.text],
          };
        }

        return todo;
      }),
    );
  }

  // DELETE TODO
  function deleteTodo(id: string) {
    const todoToDelete = todos.find((todo) => todo.id === id);

    if (!todoToDelete) return;

    void cancelTaskNotifications(todoToDelete.notificationIds);

    const deletedTodo: Todo = {
      ...todoToDelete,

      deletedAt: new Date().toLocaleString(),
    };

    setDeletedTodos((prev) => [deletedTodo, ...prev]);

    setTodos((prev) => prev.filter((todo) => todo.id !== id));
  }

  function setTaskNotificationIds(id: string, notificationIds: string[]) {
    setTodos((prev) =>
      prev.map((todo) =>
        todo.id === id ? { ...todo, notificationIds } : todo,
      ),
    );
  }

  function completeTodo(id: string) {
    const todoToComplete = todos.find((todo) => todo.id === id);
    if (!todoToComplete) return;

    setCompletedTodos((prev) => [
      { ...todoToComplete, completedAt: new Date().toISOString() },
      ...prev,
    ]);
    setTodos((prev) => prev.filter((todo) => todo.id !== id));
    setSelectedTask(null);
  }

  // DELETE CATEGORY
  function deleteCategory(category: string) {
    setTodos((prevTodos) => {
      // TASKS TO DELETE
      const tasksToDelete = prevTodos.filter(
        (todo) =>
          todo.category.trim().toLowerCase() === category.trim().toLowerCase(),
      );

      // ADD TO HISTORY
      const deletedTasks = tasksToDelete.map((todo) => ({
        ...todo,

        deletedAt: new Date().toLocaleString(),
      }));

      tasksToDelete.forEach((todo) => {
        void cancelTaskNotifications(todo.notificationIds);
      });

      // SAVE TO HISTORY
      setDeletedTodos((prevDeleted) => [...deletedTasks, ...prevDeleted]);

      // REMOVE FROM TODOS
      return prevTodos.filter(
        (todo) =>
          todo.category.trim().toLowerCase() !== category.trim().toLowerCase(),
      );
    });
  }
  // CLEAR HISTORY
  function clearHistory() {
    setDeletedTodos([]);
  }

  function clearCompletedHistory() {
    setCompletedTodos([]);
  }

  function recordFocusSession(durationMinutes: number, taskId?: string) {
    setFocusSessions((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        completedAt: new Date().toISOString(),
        durationMinutes,
        taskId,
      },
      ...prev,
    ]);
  }

  async function resetData() {
    try {
      // Cancel every scheduled reminder across all task collections.
      const allTasks = [...todos, ...deletedTodos, ...completedTodos];
      for (const task of allTasks) {
        await cancelTaskNotifications(task.notificationIds);
      }

      // Clear persisted records explicitly so nothing is reloaded later.
      await AsyncStorage.multiRemove([
        "TODOS",
        "DELETED_TODOS",
        "COMPLETED_TODOS",
        "FOCUS_SESSIONS",
      ]);

      // Clear in-memory state. The persistence effects re-save empty lists.
      setTodos([]);
      setDeletedTodos([]);
      setCompletedTodos([]);
      setFocusSessions([]);
      setSelectedTask(null);
      setAutoStartPomodoro(false);

      // Clear feedback so the user knows reset succeeded.
      Alert.alert(
        "Data reset",
        "All local task and focus data has been cleared.",
      );
    } catch (error) {
      console.log("Reset Error", error);
      Alert.alert(
        "Reset failed",
        "Something went wrong while resetting your data. Please try again.",
      );
    }
  }

  return (
    <TodoContext.Provider
      value={{
        todos,

        deletedTodos,

        completedTodos,

        focusSessions,

        groupedTodos,

        selectedTask,

        autoStartPomodoro,

        isLoaded,

        addTodo,

        updateTodo,

        deleteTodo,

        completeTodo,

        setTaskNotificationIds,

        deleteCategory,

        clearHistory,

        clearCompletedHistory,

        setSelectedTask,

        setAutoStartPomodoro,

        recordFocusSession,

        resetData,
      }}
    >
      {children}
    </TodoContext.Provider>
  );
}

export function useTodos() {
  const context = useContext(TodoContext);

  if (!context) {
    throw new Error("useTodos must be used inside TodoProvider");
  }

  return context;
}
