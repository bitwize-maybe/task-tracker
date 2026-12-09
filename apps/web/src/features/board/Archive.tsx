import TaskWorkspace from './TaskWorkspace';
import type { BoardProps } from './api';

export default function Archive({ session }: BoardProps) {
  return <TaskWorkspace session={session} archived />;
}
