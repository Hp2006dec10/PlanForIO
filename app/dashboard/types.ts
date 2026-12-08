export interface Task {
  id: string;
  name: string;
  description: string | null;
  dueDate: string | Date | null;
  priority: string;
  status: string;
  userId: string;
  listId: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface Anniversary {
  id: string;
  name: string;
  description: string | null;
  date: string | Date;
  reminderAt?: string | Date | null;
  userId: string;
  listId: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface List {
  id: string;
  name: string;
  userId: string;
  tasks: Task[];
  anniversaries?: Anniversary[];
  type: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface UserInfo {
  id: string;
  name: string;
  email: string;
  isVerified: boolean;
}

export type TaskCounts = { total: number; completed: number; pending: number; highPriority: number };
export type CollectionSummary = Omit<List, 'tasks'> & { taskCounts: TaskCounts };
export type TaskPage = { tasks: Task[]; nextCursor: string | null };
