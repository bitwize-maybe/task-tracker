import TaskWorkspace from './TaskWorkspace';
import type { BoardProps } from './api';

export default function Archive(props: BoardProps) {
  return <TaskWorkspace {...props} archived />;
}
