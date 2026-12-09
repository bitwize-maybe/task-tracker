import TaskWorkspace from './TaskWorkspace';
import type { BoardProps } from './api';

export default function Board({ session }: BoardProps) {
  return <TaskWorkspace session={session} archived={false} />;
}
