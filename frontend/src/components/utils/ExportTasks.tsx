import { parseISO } from 'date-fns';
import { toast } from 'react-toastify';
import { Task } from './types';

function formatTaskTimestamp(value: string): string {
  const parsed = parseISO(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleString();
  }
  return new Date(
    value.includes('T') ? value : `${value}T00:00:00`
  ).toLocaleString();
}

export function exportTasksAsJSON(tasks: Task[]) {
  if (!tasks || tasks.length === 0) {
    console.warn('No tasks to export.');
    toast.info('Tasks list is empty!');
    return;
  }
  const jsonString = JSON.stringify(tasks, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tasks.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTasksAsTXT(tasks: Task[]) {
  if (!tasks || tasks.length === 0) {
    console.warn('No tasks to export.');
    toast.info('Tasks list is empty!');
    return;
  }
  let txtContent = 'Your TaskWarrior Tasks\n';
  txtContent += '========================================\n\n';

  tasks.forEach((task) => {
    txtContent += `Description: ${task.description}\n`;
    txtContent += `Status: ${task.status}\n`;
    txtContent += `Project: ${task.project || 'None'}\n`;
    const tags = Array.isArray(task.tags) ? task.tags : [];
    txtContent += `Tags: ${tags.length ? tags.join(', ') : 'None'}\n`;
    txtContent += `UUID: ${task.uuid}\n`;
    txtContent += `Entry: ${formatTaskTimestamp(task.entry)}\n`;
    txtContent += `Due: ${task.due ? formatTaskTimestamp(task.due) : 'None'}\n`;
    txtContent += `----------------------------------------\n\n`;
  });

  const blob = new Blob([txtContent], { type: 'text/plain' });

  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = 'tasks.txt';
  document.body.appendChild(a);

  a.click();

  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
