import TaskWorkspace from './TaskWorkspace';
import type { BoardProps } from './api';

export default function Board(props: BoardProps) {
  return <TaskWorkspace {...props} archived={false} />;
}
