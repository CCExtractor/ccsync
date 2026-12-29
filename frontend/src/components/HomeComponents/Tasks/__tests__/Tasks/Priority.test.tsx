import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { Tasks } from '../../Tasks';
import { openTaskDialog, getRowAndClickEdit } from '../test-utils/helper';
import { createMockProps, mockTasks } from '../test-utils/setup';

jest.mock('react-toastify', () =>
  require('../test-utils/setup').createToastMock()
);
jest.mock('../../tasks-utils', () =>
  require('../test-utils/setup').createTasksUtilsMock()
);
jest.mock('../../hooks', () =>
  require('../test-utils/setup').createHooksMock()
);
jest.mock(
  '@/components/ui/select',
  () => require('../test-utils/setup').selectMock
);

describe('Priority Editing', () => {
  const { toast } = require('react-toastify');
  const hooks = require('../../hooks');
  const mockDb = hooks.TasksDatabase.mock.results[0]?.value;

  const setMockDatabaseTasks = (
    tasksList: Array<
      (typeof mockTasks)[number] & { depends?: string[]; priority?: string }
    >
  ) => {
    mockDb.tasks.where.mockImplementation(() => ({
      equals: jest.fn(() => ({
        toArray: jest.fn().mockResolvedValue(tasksList),
        delete: jest.fn().mockResolvedValue(undefined),
      })),
    }));
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setMockDatabaseTasks(mockTasks);
  });

  test('should save selected priority value to backend', async () => {
    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');

    const priorityRow = getRowAndClickEdit('Priority:');
    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    expect(hooks.modifyTaskOnBackend).toHaveBeenCalledWith(
      expect.objectContaining({ priority: 'H' })
    );
  });

  test('should preserve task depends and update priority in UI on save', async () => {
    const tasksWithDepends = mockTasks.map((task) =>
      task.description === 'Task 12'
        ? { ...task, depends: ['dep-uuid-1', 'dep-uuid-2'], priority: 'L' }
        : task
    );
    setMockDatabaseTasks(tasksWithDepends);

    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');

    expect(screen.getByText('Low (L)')).toBeInTheDocument();

    const priorityRow = getRowAndClickEdit('Priority:');
    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(hooks.modifyTaskOnBackend).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 'H',
          depends: ['dep-uuid-1', 'dep-uuid-2'],
        })
      );
      expect(
        within(priorityRow).queryByTestId('project-select')
      ).not.toBeInTheDocument();
      expect(within(priorityRow).getByText('High (H)')).toBeInTheDocument();
    });
  });

  test('should default depends to empty array when task has no depends', async () => {
    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');

    const priorityRow = getRowAndClickEdit('Priority:');
    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'M' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(hooks.modifyTaskOnBackend).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 'M',
          depends: [],
        })
      );
      expect(
        within(priorityRow).queryByTestId('project-select')
      ).not.toBeInTheDocument();
      expect(within(priorityRow).getByText('Medium (M)')).toBeInTheDocument();
    });
  });

  test('should trigger auto-sync after priority update when autoSyncOnEdit is enabled', async () => {
    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');

    const priorityRow = getRowAndClickEdit('Priority:');
    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(
      () => {
        expect(hooks.fetchTaskwarriorTasks).toHaveBeenCalled();
        expect(toast.success).toHaveBeenCalledWith(
          'Tasks synced successfully!'
        );
      },
      { timeout: 2500 }
    );
  });

  test('should preserve original priority in UI when modifyTaskOnBackend rejects', async () => {
    (hooks.modifyTaskOnBackend as jest.Mock).mockRejectedValueOnce(
      new Error('Update failed')
    );

    const tasksWithPriority = mockTasks.map((task) =>
      task.description === 'Task 12' ? { ...task, priority: 'L' } : task
    );
    setMockDatabaseTasks(tasksWithPriority);

    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');

    const priorityRow = getRowAndClickEdit('Priority:');
    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to update priority')
      );
      expect(
        within(priorityRow).queryByTestId('project-select')
      ).not.toBeInTheDocument();
      expect(within(priorityRow).getByText('Low (L)')).toBeInTheDocument();
    });

    expect(screen.queryByText('High (H)')).not.toBeInTheDocument();
  });

  test('should send empty string when NONE priority is selected', async () => {
    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');
    const priorityRow = getRowAndClickEdit('Priority:');

    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'NONE' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    expect(hooks.modifyTaskOnBackend).toHaveBeenCalledWith(
      expect.objectContaining({
        priority: '',
      })
    );
  });

  test('should show error toast when save fails', async () => {
    hooks.modifyTaskOnBackend.mockRejectedValueOnce(new Error('Network error'));

    render(<Tasks {...createMockProps()} />);
    await openTaskDialog('Task 12');
    const priorityRow = getRowAndClickEdit('Priority:');

    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to update priority')
      );
    });
  });
});
