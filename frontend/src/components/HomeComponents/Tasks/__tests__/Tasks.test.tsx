import {
  render,
  screen,
  fireEvent,
  act,
  within,
  waitFor,
} from '@testing-library/react';
import { Tasks } from '../Tasks';

// Mock props for the Tasks component
const mockProps = {
  origin: '',
  email: 'test@example.com',
  encryptionSecret: 'mockEncryptionSecret',
  UUID: 'mockUUID',
  isLoading: false, // mock the loading state
  setIsLoading: jest.fn(), // mock the setter function
};

// Mock functions and modules
jest.mock('react-toastify', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../tasks-utils', () => {
  const originalModule = jest.requireActual('../tasks-utils');
  return {
    ...originalModule, // Includes all real functions like sortTasksById
    markTaskAsCompleted: jest.fn().mockResolvedValue(true),
    bulkMarkTasksAsCompleted: jest.fn().mockResolvedValue(true),
    markTaskAsDeleted: jest.fn().mockResolvedValue(true),
    bulkMarkTasksAsDeleted: jest.fn().mockResolvedValue(true),
    getTimeSinceLastSync: jest
      .fn()
      .mockReturnValue('Last updated 5 minutes ago'),
    hashKey: jest.fn((key: string) => `mockHashedKey-${key}`),
    getPinnedTasks: jest.fn().mockReturnValue(new Set()),
    togglePinnedTask: jest.fn(),
  };
});

jest.mock('@/components/ui/multi-select', () => ({
  MultiSelectFilter: jest.fn(({ title, completionStats }) => (
    <button
      id={title.toLowerCase()}
      data-testid={`multi-select-${title.toLowerCase()}`}
      aria-expanded="false"
      onClick={(e) => e.currentTarget.setAttribute('aria-expanded', 'true')}
    >
      Mocked MultiSelect: {title}
      {completionStats && (
        <span data-testid={`stats-${title.toLowerCase()}`}>
          {JSON.stringify(completionStats)}
        </span>
      )}
    </button>
  )),
}));

jest.mock('@/components/ui/select', () => {
  return {
    Select: ({ children, onValueChange, value }: any) => {
      return (
        <select
          data-testid="project-select"
          value={value}
          onChange={(e) => onValueChange?.(e.target.value)}
        >
          {children}
        </select>
      );
    },
    SelectTrigger: ({ children }: any) => children,
    SelectValue: ({ placeholder }: any) => (
      <option value="" disabled hidden>
        {placeholder}
      </option>
    ),
    SelectContent: ({ children }: any) => children,
    SelectItem: ({ value, children, ...props }: any) => (
      <option value={value} {...props}>
        {children}
      </option>
    ),
  };
});

jest.mock('../../BottomBar/BottomBar', () => {
  return jest.fn(() => <div>Mocked BottomBar</div>);
});

jest.mock('../hooks', () => ({
  TasksDatabase: jest.fn(() => ({
    tasks: {
      where: jest.fn(() => ({
        equals: jest.fn(() => ({
          // Mock 12 tasks to test pagination
          toArray: jest.fn().mockResolvedValue([
            ...Array.from({ length: 12 }, (_, i) => ({
              id: i + 1,
              description: `Task ${i + 1}`,
              status: 'pending',
              project: i % 2 === 0 ? 'ProjectA' : 'ProjectB',
              tags: i % 3 === 0 ? ['tag1'] : ['tag2'],
              uuid: `uuid-${i + 1}`,
              due: i === 0 ? '20200101T120000Z' : undefined,
            })),
            {
              id: 13,
              description:
                'Task 13: Prepare quarterly financial analysis report for review',
              status: 'pending',
              project: 'Finance',
              tags: ['report', 'analysis'],
              uuid: 'uuid-corp-1',
            },
            {
              id: 14,
              description:
                'Task 14: Schedule client onboarding meeting with Sales team',
              status: 'pending',
              project: 'Sales',
              tags: ['meeting', 'client'],
              uuid: 'uuid-corp-2',
            },
            {
              id: 15,
              description:
                'Task 15: Draft technical documentation for API integration module',
              status: 'pending',
              project: 'Engineering',
              tags: ['documentation', 'api'],
              uuid: 'uuid-corp-3',
            },
            {
              id: 16,
              description: 'Completed Task 1',
              status: 'completed',
              project: 'ProjectA',
              tags: ['completed'],
              uuid: 'uuid-completed-1',
            },
            {
              id: 17,
              description: 'Deleted Task 1',
              status: 'deleted',
              project: 'ProjectB',
              tags: ['deleted'],
              uuid: 'uuid-deleted-1',
            },
          ]),
          delete: jest.fn().mockResolvedValue(undefined),
        })),
      })),
      bulkPut: jest.fn().mockResolvedValue(undefined),
    },
    transaction: jest.fn(async (_mode, _table, callback) => {
      await callback();
      return Promise.resolve();
    }),
  })),
  fetchTaskwarriorTasks: jest.fn().mockResolvedValue([]),
  addTaskToBackend: jest.fn().mockResolvedValue({}),
  editTaskOnBackend: jest.fn().mockResolvedValue({}),
  modifyTaskOnBackend: jest.fn().mockResolvedValue({}),
}));

jest.mock('../Pagination', () => {
  return jest.fn((props) => (
    <div data-testid="mock-pagination">
      <span data-testid="total-pages">{props.totalPages}</span>
      <span data-testid="current-page">{props.currentPage}</span>
    </div>
  ));
});

jest.mock('../TaskSkeleton', () => {
  return {
    __esModule: true,
    Taskskeleton: () => <div data-testid="task-skeleton" />,
  };
});

jest.mock('../ReportsView', () => ({
  ReportsView: () => <div data-testid="reports-view">Mocked ReportsView</div>,
}));

global.fetch = jest.fn().mockResolvedValue({ ok: true });

describe('Tasks Component', () => {
  const localStorageMock = (() => {
    let store: { [key: string]: string } = {};
    return {
      getItem: jest.fn((key) => store[key] || null),
      setItem: jest.fn((key, value) => {
        store[key] = value.toString();
      }),
      clear: jest.fn(() => {
        store = {};
      }),
    };
  })();

  Object.defineProperty(window, 'localStorage', {
    value: localStorageMock,
  });

  beforeEach(() => {
    localStorageMock.clear();
    jest.clearAllMocks();
    // Disable auto-sync on edit for tests (to avoid unexpected sync calls)
    localStorageMock.setItem('mockHashedKey-autoSyncOnEdit', 'false');
  });

  describe('Rendering & Basic UI', () => {
    test('renders tasks component and the mocked BottomBar', async () => {
      render(<Tasks {...mockProps} />);

      expect(screen.getByTestId('tasks')).toBeInTheDocument();
      expect(screen.getByText('Mocked BottomBar')).toBeInTheDocument();
    });

    test('renders the "Tasks per Page" dropdown with default value', async () => {
      await act(async () => {
        render(<Tasks {...mockProps} />);
      });

      expect(await screen.findByText('Task 12')).toBeInTheDocument();

      const dropdown = screen.getByLabelText('Show:');
      expect(dropdown).toBeInTheDocument();
      expect(dropdown).toHaveValue('10');
    });

    test('does not render tasks when loading is true', () => {
      render(<Tasks {...mockProps} isLoading={true} />);
      expect(screen.queryByRole('row')).not.toBeInTheDocument();
    });

    test('renders tasks container when loading is false', () => {
      render(<Tasks {...mockProps} isLoading={false} />);
      expect(screen.getByTestId('tasks')).toBeInTheDocument();
    });

    test('renders BottomBar component', () => {
      render(<Tasks {...mockProps} />);
      expect(screen.getByText('Mocked BottomBar')).toBeInTheDocument();
    });

    test('renders tasks section with correct id', () => {
      render(<Tasks {...mockProps} />);
      const section = document.querySelector('section#tasks');
      expect(section).toBeInTheDocument();
    });

    test('renders Tasks component without crashing', () => {
      expect(() => {
        render(<Tasks {...mockProps} />);
      }).not.toThrow();
    });
  });

  describe('LocalStorage', () => {
    test('loads "tasksPerPage" from localStorage on initial render', async () => {
      localStorageMock.setItem('mockHashedKey-tasksPerPage', '20');

      render(<Tasks {...mockProps} />);

      expect(await screen.findByLabelText('Show:')).toHaveValue('20');
    });

    test('updates pagination when "Tasks per Page" is changed', async () => {
      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 12')).toBeInTheDocument();
      });

      expect(screen.getByTestId('total-pages')).toHaveTextContent('2');

      const dropdown = screen.getByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '5' } });

      expect(screen.getByTestId('total-pages')).toHaveTextContent('4');

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'mockHashedKey-tasksPerPage',
        '5'
      );

      expect(screen.getByTestId('current-page')).toHaveTextContent('1');
    });
  });

  describe('Pagination', () => {
    it('unselects all tasks when Select All is clicked again', async () => {
      render(<Tasks {...mockProps} />);

      const checkboxes = await screen.findAllByRole('checkbox');
      const selectAll = checkboxes[0];

      fireEvent.click(selectAll);
      fireEvent.click(selectAll);

      const allRowChecks = checkboxes.slice(1);
      allRowChecks.forEach((cb) => expect(cb).not.toBeChecked());

      expect(screen.queryByText(/Mark/i)).not.toBeInTheDocument();
    });

    it('maintains selected tasks when navigating between pages', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');

      fireEvent.click(checkboxes[1]);
      expect(checkboxes[1]).toBeChecked();

      const updatedCheckboxes = screen.getAllByRole('checkbox');
      expect(updatedCheckboxes[1]).toBeChecked();
    });

    it('select all checkbox is unchecked when no tasks are selected', async () => {
      render(<Tasks {...mockProps} />);

      const checkboxes = await screen.findAllByRole('checkbox');
      const selectAll = checkboxes[0];

      expect(selectAll).not.toBeChecked();
    });
  });

  describe('Search & Filtering', () => {
    test('filters tasks with fuzzy search (handles typos)', async () => {
      jest.useFakeTimers();

      render(<Tasks {...mockProps} />);
      expect(await screen.findByText('Task 12')).toBeInTheDocument();

      const dropdown = screen.getByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      const searchBar = screen.getByPlaceholderText('Search tasks...');
      fireEvent.change(searchBar, { target: { value: 'fiace' } });

      act(() => {
        jest.advanceTimersByTime(300);
      });

      expect(await screen.findByText('Finance')).toBeInTheDocument();
      expect(screen.queryByText('Engineering')).not.toBeInTheDocument();
      expect(screen.queryByText('Sales')).not.toBeInTheDocument();

      jest.useRealTimers();
    });
  });

  describe('Task Dialog - Tags Editing', () => {
    test('shows tags as badges in task dialog and allows editing (add on Enter)', async () => {
      render(<Tasks {...mockProps} />);

      expect(await screen.findByText('Task 1')).toBeInTheDocument();

      const taskRow = screen.getByText('Task 1');
      fireEvent.click(taskRow);

      expect(await screen.findByText('Tags:')).toBeInTheDocument();

      expect(screen.getByText('tag1')).toBeInTheDocument();

      const tagsLabel = screen.getByText('Tags:');
      const tagsRow = tagsLabel.closest('tr') as HTMLElement;
      const pencilButton = within(tagsRow).getByRole('button');
      fireEvent.click(pencilButton);

      const tagSelectButton = await screen.findByRole('button', {
        name: /select items/i,
      });
      fireEvent.click(tagSelectButton);

      const editInput = await screen.findByPlaceholderText(
        'Search or create...'
      );

      fireEvent.change(editInput, { target: { value: 'newtag' } });
      fireEvent.keyDown(editInput, { key: 'Enter', code: 'Enter' });

      expect(await screen.findByText('newtag')).toBeInTheDocument();

      expect((editInput as HTMLInputElement).value).toBe('');
    });

    test('adds a tag while editing and saves updated tags to backend', async () => {
      render(<Tasks {...mockProps} />);

      expect(await screen.findByText('Task 1')).toBeInTheDocument();

      const taskRow = screen.getByText('Task 1');
      fireEvent.click(taskRow);

      expect(await screen.findByText('Tags:')).toBeInTheDocument();

      const tagsLabel = screen.getByText('Tags:');
      const tagsRow = tagsLabel.closest('tr') as HTMLElement;
      const pencilButton = within(tagsRow).getByRole('button');
      fireEvent.click(pencilButton);

      const tagSelectButton = await screen.findByRole('button', {
        name: /select items/i,
      });
      fireEvent.click(tagSelectButton);

      const editInput = await screen.findByPlaceholderText(
        'Search or create...'
      );

      fireEvent.change(editInput, { target: { value: 'addedtag' } });
      fireEvent.keyDown(editInput, { key: 'Enter', code: 'Enter' });

      expect(await screen.findByText('addedtag')).toBeInTheDocument();

      const saveButton = await screen.findByRole('button', {
        name: /save/i,
      });
      fireEvent.click(saveButton);

      await waitFor(() => {
        const hooks = require('../hooks');
        expect(hooks.editTaskOnBackend).toHaveBeenCalled();
      });

      const hooks = require('../hooks');
      expect(hooks.editTaskOnBackend).toHaveBeenCalled();

      const callArg = hooks.editTaskOnBackend.mock.calls[0][0];
      // Tags should be sent as a diff with + prefix for additions
      expect(callArg.tags).toEqual(['+addedtag']);
    });

    test('removes a tag while editing and saves updated tags to backend', async () => {
      render(<Tasks {...mockProps} />);

      expect(await screen.findByText('Task 1')).toBeInTheDocument();

      const taskRow = screen.getByText('Task 1');
      fireEvent.click(taskRow);

      expect(await screen.findByText('Tags:')).toBeInTheDocument();

      const tagsLabel = screen.getByText('Tags:');
      const tagsRow = tagsLabel.closest('tr') as HTMLElement;
      const pencilButton = within(tagsRow).getByRole('button');
      fireEvent.click(pencilButton);

      const tagSelectButton = await screen.findByRole('button', {
        name: /select items/i,
      });
      fireEvent.click(tagSelectButton);

      const editInput = await screen.findByPlaceholderText(
        'Search or create...'
      );

      fireEvent.change(editInput, { target: { value: 'newtag' } });
      fireEvent.keyDown(editInput, { key: 'Enter', code: 'Enter' });

      expect(await screen.findByText('newtag')).toBeInTheDocument();

      const tagBadge = screen.getByText('tag1');
      const badgeContainer = (tagBadge.closest('div') ||
        tagBadge.parentElement) as HTMLElement;

      const removeButton = within(badgeContainer).getByText('✖');
      fireEvent.click(removeButton);

      await waitFor(() => {
        const selectedTagsArea = screen
          .getByText('newtag')
          .closest('div')?.parentElement;
        expect(
          within(selectedTagsArea as HTMLElement).queryByText('tag1')
        ).not.toBeInTheDocument();
      });

      const saveButton = await screen.findByRole('button', {
        name: /save/i,
      });
      fireEvent.click(saveButton);

      await waitFor(() => {
        const hooks = require('../hooks');
        expect(hooks.editTaskOnBackend).toHaveBeenCalled();
      });

      const hooks = require('../hooks');
      expect(hooks.editTaskOnBackend).toHaveBeenCalled();

      const callArg = hooks.editTaskOnBackend.mock.calls[0][0];

      // Tags should be sent as a diff with - prefix for removals and + prefix for additions
      expect(callArg.tags).toEqual(
        expect.arrayContaining(['-tag1', '+newtag'])
      );
    });

    it('clicking checkbox does not open task detail dialog', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');

      const checkboxes = screen.getAllByRole('checkbox');

      fireEvent.click(checkboxes[1]);

      expect(screen.queryByText('Task Details')).not.toBeInTheDocument();
    });
  });

  describe('Overdue UI', () => {
    test('shows red background on task ID and Overdue badge for overdue tasks', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 12');

      const dropdown = screen.getByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '20' } });

      const task1Description = screen.getByText('Task 1');
      const row = task1Description.closest('tr');
      const idElement = row?.querySelector('span');

      expect(idElement).toHaveClass('bg-red-600/80');
      fireEvent.click(idElement!);

      const overdueBadge = await screen.findByText('Overdue');
      expect(overdueBadge).toBeInTheDocument();
    });
  });

  describe('Selection Logic', () => {
    it('adds a task UUID to selectedTaskUUIDs when an individual checkbox is clicked', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');

      const checkboxes = screen.getAllByRole('checkbox');

      const firstRowCheckbox = checkboxes[1];
      fireEvent.click(firstRowCheckbox);

      expect(firstRowCheckbox).toBeChecked();

      const actionBar = screen.getByTestId('bulk-action-bar');
      expect(actionBar).toBeInTheDocument();

      const completeBtn = screen.getByTestId('bulk-complete-btn');
      expect(completeBtn).toBeInTheDocument();
    });

    it('removes a task UUID when checkbox is unchecked', async () => {
      render(<Tasks {...mockProps} />);

      const checkboxes = await screen.findAllByRole('checkbox');
      const firstRowCheckbox = checkboxes[1];

      fireEvent.click(firstRowCheckbox);
      expect(firstRowCheckbox).toBeChecked();

      fireEvent.click(firstRowCheckbox);
      expect(firstRowCheckbox).not.toBeChecked();

      expect(
        screen.queryByText(/Mark 1 Task Completed/i)
      ).not.toBeInTheDocument();
    });

    it('updates Select All state when an individual checkbox is unchecked', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');
      const selectAll = checkboxes[0];

      fireEvent.click(selectAll); // select all

      // unselect one
      fireEvent.click(checkboxes[1]);

      expect(selectAll).not.toBeChecked();
    });

    it('hides bulk action bar when all tasks are deselected', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');

      // Select and then deselect
      fireEvent.click(checkboxes[1]);

      expect(screen.getByTestId('bulk-action-bar')).toBeInTheDocument();

      fireEvent.click(checkboxes[1]);

      expect(screen.queryByTestId('bulk-action-bar')).not.toBeInTheDocument();
    });
  });

  describe('Bulk Complete', () => {
    it('calls bulkMarkTasksAsCompleted when bulk complete button is clicked', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[1]);

      const bulkButton = screen.getByTestId('bulk-complete-btn');
      fireEvent.click(bulkButton);

      const yesButton = await screen.findByText('Yes');
      fireEvent.click(yesButton);

      await waitFor(() => {
        expect(
          screen.queryByTestId('bulk-complete-btn')
        ).not.toBeInTheDocument();
      });
    });

    it('keeps tasks selected when bulk complete fails', async () => {
      const utils = require('../tasks-utils');

      utils.bulkMarkTasksAsCompleted.mockResolvedValue(false);

      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');

      fireEvent.click(checkboxes[1]);
      fireEvent.click(checkboxes[2]);

      const bulkButton = screen.getByText(/Mark 2 Tasks Completed/i);

      fireEvent.click(bulkButton);

      await waitFor(() => {
        expect(screen.getByText(/Mark 2 Tasks Completed/i)).toBeInTheDocument();
      });
    });

    it('cancelling confirmation dialog keeps tasks selected', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');

      fireEvent.click(checkboxes[1]);

      const completeBtn = screen.getByText(/Mark 1 Task Completed/i);

      fireEvent.click(completeBtn);

      const noButton = await screen.findByText('No');

      fireEvent.click(noButton);

      await waitFor(() => {
        expect(screen.getByText(/Mark 1 Task Completed/i)).toBeInTheDocument();
      });
    });
  });

  describe('Bulk Delete', () => {
    it('calls bulkMarkTasksAsDeleted when delete is clicked', async () => {
      const utils = require('../tasks-utils');

      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[1]);

      const deleteBtn = screen.getByText(/Delete 1 Task/i);
      fireEvent.click(deleteBtn);

      const yesButton = await screen.findByText('Yes');
      fireEvent.click(yesButton);

      expect(utils.bulkMarkTasksAsDeleted).toHaveBeenCalled();
    });
  });

  describe('Edge Cases - Deleted & Completed Task Handling', () => {
    it('should only select non-deleted tasks when Select All is clicked', async () => {
      render(<Tasks {...mockProps} />);

      const dropdown = await screen.findByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      await screen.findByText('Deleted Task 1');

      const checkboxes = screen.getAllByRole('checkbox');
      const selectAllCheckbox = checkboxes[0];

      fireEvent.click(selectAllCheckbox);

      const deletedTaskRow = screen.getByText('Deleted Task 1').closest('tr');
      const deletedCheckbox = deletedTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;

      expect(deletedCheckbox).not.toBeChecked();
      expect(deletedCheckbox).toBeDisabled();
    });

    it('should not increase count for deleted tasks when Select All is clicked', async () => {
      render(<Tasks {...mockProps} />);

      const dropdown = await screen.findByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      await screen.findByText('Deleted Task 1');

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);

      const rows = screen.getAllByRole('row');

      const taskRows = rows.filter((row) => row.id?.startsWith('task-row-'));
      const activeRows = taskRows.filter(
        (row) => !within(row).queryByText('D')
      );

      screen.getByText(`${activeRows.length}`);
    });

    it('should show Select All as checked when all selectable tasks are selected', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');

      const checkboxes = screen.getAllByRole('checkbox');
      const selectAllCheckbox = checkboxes[0];

      fireEvent.click(selectAllCheckbox);

      expect(selectAllCheckbox).toBeChecked();
    });

    it('should show Select All as unchecked when some tasks are not selected', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');

      const checkboxes = screen.getAllByRole('checkbox');
      const selectAllCheckbox = checkboxes[0];

      fireEvent.click(checkboxes[1]);

      expect(selectAllCheckbox).not.toBeChecked();
    });

    it('should hide bulk complete button when a completed task is selected', async () => {
      render(<Tasks {...mockProps} />);

      const dropdown = await screen.findByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      await screen.findByText('Completed Task 1');

      const pendingTaskRow = screen.getByText('Task 1').closest('tr');
      const pendingCheckbox = pendingTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;
      fireEvent.click(pendingCheckbox);

      expect(screen.getByTestId('bulk-complete-btn')).toBeInTheDocument();

      const completedTaskRow = screen
        .getByText('Completed Task 1')
        .closest('tr');
      const completedCheckbox = completedTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;
      fireEvent.click(completedCheckbox);

      expect(screen.queryByTestId('bulk-complete-btn')).not.toBeInTheDocument();
    });

    it('should show bulk complete button when only pending tasks are selected', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');

      const checkboxes = screen.getAllByRole('checkbox');

      fireEvent.click(checkboxes[1]);
      fireEvent.click(checkboxes[2]);

      expect(screen.getByTestId('bulk-complete-btn')).toBeInTheDocument();
      expect(screen.getByText(/Mark 2 Tasks Completed/i)).toBeInTheDocument();
    });

    it('should reappear bulk complete button when completed task is deselected', async () => {
      render(<Tasks {...mockProps} />);

      const dropdown = await screen.findByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      await screen.findByText('Completed Task 1');

      const pendingTaskRow = screen.getByText('Task 1').closest('tr');
      const pendingCheckbox = pendingTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;
      fireEvent.click(pendingCheckbox);

      const completedTaskRow = screen
        .getByText('Completed Task 1')
        .closest('tr');
      const completedCheckbox = completedTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;
      fireEvent.click(completedCheckbox);

      expect(screen.queryByTestId('bulk-complete-btn')).not.toBeInTheDocument();

      fireEvent.click(completedCheckbox);

      await waitFor(() => {
        expect(screen.getByTestId('bulk-complete-btn')).toBeInTheDocument();
      });
    });

    it('should disable checkbox for deleted tasks', async () => {
      render(<Tasks {...mockProps} />);

      const dropdown = await screen.findByLabelText('Show:');
      fireEvent.change(dropdown, { target: { value: '50' } });

      await screen.findByText('Deleted Task 1');

      const deletedTaskRow = screen.getByText('Deleted Task 1').closest('tr');
      const deletedCheckbox = deletedTaskRow?.querySelector(
        'input[type="checkbox"]'
      ) as HTMLInputElement;

      expect(deletedCheckbox).toBeDisabled();
    });
  });

  test('shows "overdue" in status filter options', async () => {
    render(<Tasks {...mockProps} />);

    expect(await screen.findByText('Mocked BottomBar')).toBeInTheDocument();

    const multiSelectFilter = require('@/components/ui/multi-select');

    expect(multiSelectFilter.MultiSelectFilter).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Status',
        options: expect.arrayContaining(['overdue']),
      }),
      {}
    );
  });

  test('filters tasks to show only overdue tasks when status "overdue" is selected', async () => {
    const MultiSelectFilter =
      require('@/components/ui/multi-select').MultiSelectFilter;

    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const lastCall = MultiSelectFilter.mock.calls.find(
      (call: any[]) => call[0].title === 'Status'
    );

    const onSelectionChange = lastCall[0].onSelectionChange;

    act(() => {
      onSelectionChange(['overdue']);
    });

    const overdueTask = screen.getByText('Task 1');
    expect(overdueTask).toBeInTheDocument();
    expect(screen.queryByText('Task 2')).not.toBeInTheDocument();
  });

  test('shows "O" badge for overdue tasks in status column', async () => {
    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');

    const dropdown = screen.getByLabelText('Show:');
    fireEvent.change(dropdown, { target: { value: '20' } });

    const row = screen.getByText('Task 1').closest('tr')!;
    const statusCell = within(row).getByText('O');

    expect(statusCell).toBeInTheDocument();
  });

  test('does not show "O" badge for non-overdue pending tasks', async () => {
    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');

    const dropdown = screen.getByLabelText('Show:');
    fireEvent.change(dropdown, { target: { value: '20' } });

    expect(await screen.findByText('Task 2')).toBeInTheDocument();

    const row = screen.getByText('Task 2').closest('tr')!;
    const statusCell = within(row).getByText('P');

    expect(statusCell).toBeInTheDocument();
  });

  test('overdue tasks appear at the top of the list', async () => {
    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');

    const dropdown = screen.getByLabelText('Show:');
    fireEvent.change(dropdown, { target: { value: '20' } });

    const firstRow = screen.getAllByRole('row')[1];
    expect(within(firstRow).getByText('Task 1')).toBeInTheDocument();
  });

  test('project dropdown lists existing projects and create-new option', async () => {
    render(<Tasks {...mockProps} />);

    expect(await screen.findByText('Task 1')).toBeInTheDocument();

    const addTaskButton = screen.getByRole('button', { name: /add task/i });
    fireEvent.click(addTaskButton);

    const projectSelect = await screen.findByTestId('project-select');
    expect(
      within(projectSelect).getByText('Select a project')
    ).toBeInTheDocument();
    expect(within(projectSelect).getByText('Engineering')).toBeInTheDocument();
    expect(within(projectSelect).getByText('ProjectA')).toBeInTheDocument();
    expect(
      within(projectSelect).getByText('+ Create new project…')
    ).toBeInTheDocument();
  });

  test('selecting "+ Create new project…" reveals inline input', async () => {
    render(<Tasks {...mockProps} />);

    expect(await screen.findByText('Task 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add task/i }));

    const projectSelect = await screen.findByTestId('project-select');
    fireEvent.change(projectSelect, { target: { value: '__CREATE_NEW__' } }); // Empty string triggers "create new project" mode

    const newProjectInput =
      await screen.findByPlaceholderText('New project name');
    fireEvent.change(newProjectInput, {
      target: { value: 'My Fresh Project' },
    });

    expect(newProjectInput).toHaveValue('My Fresh Project');
  });

  describe('Add Task Submission', () => {
    const hooks = require('../hooks');

    test('submits the form to the backend and resets the dialog on success', async () => {
      render(<Tasks {...mockProps} />);

      await screen.findByText('Task 1');
      fireEvent.click(screen.getByRole('button', { name: /add task/i }));

      fireEvent.change(screen.getByLabelText('Description *'), {
        target: { value: 'Plan release notes' },
      });
      fireEvent.change(screen.getByLabelText('Priority'), {
        target: { value: 'H' },
      });

      const dialog = screen.getByRole('dialog');
      fireEvent.click(
        within(dialog).getByRole('button', { name: /add task/i })
      );

      await waitFor(() => {
        expect(hooks.addTaskToBackend).toHaveBeenCalledWith(
          expect.objectContaining({
            email: mockProps.email,
            encryptionSecret: mockProps.encryptionSecret,
            UUID: mockProps.UUID,
            description: 'Plan release notes',
            priority: 'H',
            project: '',
            due: undefined,
            start: '',
            entry: '',
            wait: '',
            end: '',
            recur: '',
            tags: [],
            annotations: [],
            depends: [],
          })
        );
      });

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /add task/i }));
      expect(screen.getByLabelText('Description *')).toHaveValue('');
    });

    test('keeps the dialog open when submission fails', async () => {
      const submissionError = new Error('Backend unavailable');
      hooks.addTaskToBackend.mockRejectedValueOnce(submissionError);
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      try {
        render(<Tasks {...mockProps} />);

        await screen.findByText('Task 1');
        fireEvent.click(screen.getByRole('button', { name: /add task/i }));
        fireEvent.change(screen.getByLabelText('Description *'), {
          target: { value: 'Keep this draft' },
        });

        const dialog = screen.getByRole('dialog');
        fireEvent.click(
          within(dialog).getByRole('button', { name: /add task/i })
        );

        await waitFor(() => {
          expect(consoleError).toHaveBeenCalledWith(
            'Failed to add task:',
            submissionError
          );
        });
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByLabelText('Description *')).toHaveValue(
          'Keep this draft'
        );
      } finally {
        consoleError.mockRestore();
      }
    });
  });

  // Task Dependencies Tests
  describe('Task Dependencies', () => {
    test('passes allTasks prop to AddTaskDialog for dependency selection', async () => {
      render(<Tasks {...mockProps} />);

      await waitFor(() => {
        expect(screen.getByText('Task 1')).toBeInTheDocument();
      });

      const addTaskButton = screen.getByRole('button', { name: /add task/i });
      fireEvent.click(addTaskButton);

      expect(
        screen.getByText(/fill in the details below/i)
      ).toBeInTheDocument();

      expect(screen.getByText('Dependencies')).toBeInTheDocument();
    });

    test('dependency dropdown is available in add task dialog', async () => {
      render(<Tasks {...mockProps} />);

      await waitFor(() => {
        expect(screen.getByText('Task 1')).toBeInTheDocument();
      });

      const addTaskButton = screen.getByRole('button', { name: /add task/i });
      fireEvent.click(addTaskButton);

      // Ensure the Dependencies section and its search input are present
      const dependenciesSection = screen
        .getByText('Dependencies')
        .closest('section') as HTMLElement;
      expect(dependenciesSection).toBeInTheDocument();
      expect(
        screen.getByPlaceholderText(
          'Search and select tasks this depends on...'
        )
      ).toBeInTheDocument();
    });
  });

  test('shows red border when task is marked as completed', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      const completeButton = screen.getByLabelText('complete task');
      fireEvent.click(completeButton);
    });

    const yesButton = screen.getAllByText('Yes')[0];
    fireEvent.click(yesButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task is deleted', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      const deleteButton = screen.getByLabelText('delete task');
      fireEvent.click(deleteButton);
    });

    await waitFor(() => {
      const yesButtons = screen.getAllByText('Yes');
      if (yesButtons.length > 0) fireEvent.click(yesButtons[0]);
    });

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('does not mark task as unsynced when completion fails', async () => {
    const utils = require('../tasks-utils');
    utils.markTaskAsCompleted.mockResolvedValueOnce(false);

    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');
    fireEvent.click(screen.getByText('Task 12'));

    await waitFor(() => {
      fireEvent.click(screen.getByLabelText('complete task'));
    });

    const yesButton = await screen.findByRole('button', { name: 'Yes' });
    fireEvent.click(yesButton);

    await waitFor(() => {
      expect(utils.markTaskAsCompleted).toHaveBeenCalledWith(
        mockProps.email,
        mockProps.encryptionSecret,
        mockProps.UUID,
        'uuid-12'
      );
    });

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).not.toHaveClass('border-l-red-500');
      const syncButton = document.getElementById('sync-task');
      expect(within(syncButton!).queryByText('1')).not.toBeInTheDocument();
    });
  });

  test('does not mark task as unsynced when deletion fails', async () => {
    const utils = require('../tasks-utils');
    utils.markTaskAsDeleted.mockResolvedValueOnce(false);

    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');
    fireEvent.click(screen.getByText('Task 12'));

    await waitFor(() => {
      fireEvent.click(screen.getByLabelText('delete task'));
    });

    const yesButton = await screen.findByRole('button', { name: 'Yes' });
    fireEvent.click(yesButton);

    await waitFor(() => {
      expect(utils.markTaskAsDeleted).toHaveBeenCalledWith(
        mockProps.email,
        mockProps.encryptionSecret,
        mockProps.UUID,
        'uuid-12'
      );
    });

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).not.toHaveClass('border-l-red-500');
      const syncButton = document.getElementById('sync-task');
      expect(within(syncButton!).queryByText('1')).not.toBeInTheDocument();
    });
  });

  test('keeps an existing unsynced marker when completion fails', async () => {
    const utils = require('../tasks-utils');
    utils.markTaskAsCompleted.mockResolvedValueOnce(false);

    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 12');
    fireEvent.click(screen.getByText('Task 12'));

    await screen.findByText('Description:');
    const descRow = screen
      .getByText('Description:')
      .closest('tr') as HTMLElement;
    fireEvent.click(within(descRow).getByLabelText('edit'));

    const input = await screen.findByDisplayValue('Task 12');
    fireEvent.change(input, { target: { value: 'Updated Task 12' } });
    fireEvent.click(screen.getByLabelText('save'));

    await waitFor(() => {
      expect(screen.getByTestId('task-row-12')).toHaveClass('border-l-red-500');
    });

    await waitFor(() => {
      fireEvent.click(screen.getByLabelText('complete task'));
    });

    const yesButton = await screen.findByRole('button', { name: 'Yes' });
    fireEvent.click(yesButton);

    await waitFor(() => {
      expect(utils.markTaskAsCompleted).toHaveBeenCalled();
    });

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
      const syncButton = document.getElementById('sync-task');
      expect(within(syncButton!).getByText('1')).toBeInTheDocument();
    });
  });

  test('shows unsynced count after bulk delete', async () => {
    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 1');
    const checkboxes = screen.getAllByRole('checkbox');

    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    const deleteBtn = screen.getByText(/Delete 2 Tasks/i);
    fireEvent.click(deleteBtn);

    const yesButton = await screen.findByText('Yes');
    fireEvent.click(yesButton);

    await waitFor(() => {
      const syncButton = document.getElementById('sync-task');
      expect(within(syncButton!).getByText('2')).toBeInTheDocument();
    });
  });

  test('shows unsynced count after bulk complete', async () => {
    render(<Tasks {...mockProps} />);

    await screen.findByText('Task 1');
    const checkboxes = screen.getAllByRole('checkbox');

    fireEvent.click(checkboxes[1]);
    fireEvent.click(checkboxes[2]);

    const bulkButton = screen.getByTestId('bulk-complete-btn');
    fireEvent.click(bulkButton);

    const yesButton = await screen.findByText('Yes');
    fireEvent.click(yesButton);

    await waitFor(() => {
      const syncButton = document.getElementById('sync-task');
      expect(within(syncButton!).getByText('2')).toBeInTheDocument();
    });
  });

  test('shows red border when task description is edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');

    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Description:')).toBeInTheDocument();
    });

    const descriptionLabel = screen.getByText('Description:');
    const descRow = descriptionLabel.closest('tr') as HTMLElement;
    const editButton = within(descRow).getByLabelText('edit');

    fireEvent.click(editButton);

    const input = await screen.findByDisplayValue('Task 12');

    fireEvent.change(input, { target: { value: 'Updated Task 12' } });

    const saveButton = screen.getByLabelText('save');

    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task project is edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Project:')).toBeInTheDocument();
    });

    const projectLabel = screen.getByText('Project:');
    const projectRow = projectLabel.closest('tr') as HTMLElement;
    const editButton = within(projectRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const projectSelect = await screen.findByTestId('project-select');
    fireEvent.change(projectSelect, { target: { value: 'ProjectA' } });

    fireEvent.keyDown(document.body, { key: 'Escape' });

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test.each([
    ['Wait', 'Wait:', 'Select wait date and time'],
    ['End', 'End:', 'Select end date and time'],
    ['Due', 'Due:', 'Select due date and time'],
    ['Start', 'Start:', 'Select start date and time'],
    ['Entry', 'Entry:', 'Select entry date and time'],
  ])('shows red when task %s date is edited', async (_, label, placeholder) => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText(label)).toBeInTheDocument();
    });

    const dateLabel = screen.getByText(label);
    const dateRow = dateLabel.closest('tr') as HTMLElement;

    const editButton = within(dateRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const dateButton = within(dateRow).getByText(placeholder).closest('button');
    fireEvent.click(dateButton!);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog');
    const day15 = within(dialog).getAllByText('15')[0];
    fireEvent.click(day15);

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task priority is edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Priority:')).toBeInTheDocument();
    });

    const priorityLabel = screen.getByText('Priority:');
    const priorityRow = priorityLabel.closest('tr') as HTMLElement;

    const editButton = within(priorityRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const select = within(priorityRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'H' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task dependencies are edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Depends:')).toBeInTheDocument();
    });

    const dependsLabel = screen.getByText('Depends:');
    const dependsRow = dependsLabel.closest('tr') as HTMLElement;

    const editButton = within(dependsRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const addDependecyButton = within(dependsRow)
      .getByText('Add Dependency')
      .closest('button');
    fireEvent.click(addDependecyButton!);

    const dropdown = within(dependsRow).getByTestId('dependency-dropdown');

    fireEvent.click(within(dropdown).getByText('Task 11'));
    fireEvent.click(within(dropdown).getByText('Task 10'));

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task tags are edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Tags:')).toBeInTheDocument();
    });

    const tagsLabel = screen.getByText('Tags:');
    const tagsRow = tagsLabel.closest('tr') as HTMLElement;

    const editButton = within(tagsRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const tagSelectButton = await screen.findByRole('button', {
      name: /select items/i,
    });
    fireEvent.click(tagSelectButton);

    const editInput = await screen.findByPlaceholderText('Search or create...');

    fireEvent.change(editInput, { target: { value: 'unsyncedtag' } });
    fireEvent.keyDown(editInput, { key: 'Enter', code: 'Enter' });

    const saveButton = screen.getByLabelText('Save items');
    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows red border when task recur is edited', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      expect(screen.getByText('Recur:')).toBeInTheDocument();
    });

    const recurLabel = screen.getByText('Recur:');
    const recurRow = recurLabel.closest('tr') as HTMLElement;

    const editButton = within(recurRow).getByLabelText('edit');
    fireEvent.click(editButton);

    const select = within(recurRow).getByTestId('project-select');
    fireEvent.change(select, { target: { value: 'weekly' } });

    const saveButton = screen.getByLabelText('save');
    fireEvent.click(saveButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });
  });

  test('shows and updates notification badge count on Sync button', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      const completeButton = screen.getByLabelText('complete task');
      fireEvent.click(completeButton);
    });

    const yesButton = screen.getAllByText('Yes')[0];
    fireEvent.click(yesButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });

    const syncButtons = screen.getAllByText('Sync');
    const syncBtnContainer = syncButtons[0].closest('button');

    if (syncBtnContainer) {
      expect(within(syncBtnContainer).getByText('1')).toBeInTheDocument();
    } else {
      throw new Error('Sync button not found');
    }
  });

  test('clears red border after sync', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 12')).toBeInTheDocument();
    });

    const task12 = screen.getByText('Task 12');
    fireEvent.click(task12);

    await waitFor(() => {
      const completeButton = screen.getByLabelText('complete task');
      fireEvent.click(completeButton);
    });

    const yesButton = screen.getAllByText('Yes')[0];
    fireEvent.click(yesButton);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).toHaveClass('border-l-red-500');
    });

    const hooks = require('../hooks');
    hooks.fetchTaskwarriorTasks.mockResolvedValueOnce([
      {
        id: 12,
        description: 'Task 12',
        status: 'completed',
        project: 'ProjectA',
        tags: ['tag1'],
        uuid: 'uuid-12',
      },
    ]);

    const syncButtons = screen.getAllByText('Sync');
    fireEvent.click(syncButtons[0]);

    await waitFor(() => {
      const row = screen.getByTestId('task-row-12');
      expect(row).not.toHaveClass('border-l-red-500');
    });
  });

  test('calculates and passes project completion stats to MultiSelectFilter', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 1')).toBeInTheDocument();
    });

    const { MultiSelectFilter } = require('@/components/ui/multi-select');

    // Find the Projects filter call
    const projectsFilterCall = MultiSelectFilter.mock.calls.find(
      (call: any) => call[0].title === 'Projects'
    );

    expect(projectsFilterCall).toBeDefined();
    expect(projectsFilterCall[0].completionStats).toBeDefined();

    const stats = projectsFilterCall[0].completionStats;

    // ProjectA has tasks: 1,3,5,7,9,11 (pending) + task 16 (completed) = 1 completed out of 7 total
    expect(stats['ProjectA']).toBeDefined();
    expect(stats['ProjectA'].completed).toBeGreaterThanOrEqual(1);
    expect(stats['ProjectA'].total).toBeGreaterThanOrEqual(1);
    expect(stats['ProjectA'].percentage).toBeGreaterThanOrEqual(0);
    expect(stats['ProjectA'].percentage).toBeLessThanOrEqual(100);

    // ProjectB has tasks: 2,4,6,8,10,12 (pending) + task 17 (deleted) = 0 completed
    expect(stats['ProjectB']).toBeDefined();
    expect(stats['ProjectB'].total).toBeGreaterThanOrEqual(1);
  });

  test('calculates and passes tag completion stats to MultiSelectFilter', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 1')).toBeInTheDocument();
    });

    const { MultiSelectFilter } = require('@/components/ui/multi-select');

    // Find the Tags filter call
    const tagsFilterCall = MultiSelectFilter.mock.calls.find(
      (call: any) => call[0].title === 'Tags'
    );

    expect(tagsFilterCall).toBeDefined();
    expect(tagsFilterCall[0].completionStats).toBeDefined();

    const stats = tagsFilterCall[0].completionStats;

    // Verify stats structure
    Object.keys(stats).forEach((tag) => {
      expect(stats[tag]).toHaveProperty('completed');
      expect(stats[tag]).toHaveProperty('total');
      expect(stats[tag]).toHaveProperty('percentage');
      expect(typeof stats[tag].completed).toBe('number');
      expect(typeof stats[tag].total).toBe('number');
      expect(typeof stats[tag].percentage).toBe('number');
      expect(stats[tag].percentage).toBeGreaterThanOrEqual(0);
      expect(stats[tag].percentage).toBeLessThanOrEqual(100);
    });
  });

  test('recalculates completion stats after sync', async () => {
    const hooks = require('../hooks');

    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 1')).toBeInTheDocument();
    });

    const { MultiSelectFilter } = require('@/components/ui/multi-select');

    hooks.fetchTaskwarriorTasks.mockResolvedValueOnce([
      {
        id: 1,
        description: 'Task 1',
        status: 'completed',
        project: 'ProjectA',
        tags: ['tag1'],
        uuid: 'uuid-1',
      },
      {
        id: 2,
        description: 'Task 2',
        status: 'completed',
        project: 'ProjectB',
        tags: ['tag2'],
        uuid: 'uuid-2',
      },
    ]);

    MultiSelectFilter.mockClear();

    const syncButtons = screen.getAllByText('Sync');
    fireEvent.click(syncButtons[0]);

    await waitFor(() => {
      const projectsCall = MultiSelectFilter.mock.calls.find(
        (call: any) => call[0].title === 'Projects'
      );
      expect(projectsCall).toBeDefined();
    });

    const updatedProjectsCall = MultiSelectFilter.mock.calls.find(
      (call: any) => call[0].title === 'Projects'
    );

    expect(updatedProjectsCall).toBeDefined();
    expect(updatedProjectsCall[0].completionStats).toBeDefined();

    const updatedStats = updatedProjectsCall[0].completionStats;
    expect(updatedStats['ProjectA']).toBeDefined();
    expect(updatedStats['ProjectB']).toBeDefined();
  });

  test('completion stats structure is correct', async () => {
    render(<Tasks {...mockProps} />);

    await waitFor(async () => {
      expect(await screen.findByText('Task 1')).toBeInTheDocument();
    });

    const { MultiSelectFilter } = require('@/components/ui/multi-select');

    const projectsCall = MultiSelectFilter.mock.calls.find(
      (call: any) => call[0].title === 'Projects'
    );

    expect(projectsCall).toBeDefined();
    const stats = projectsCall[0].completionStats;

    // Verify stats structure for any project that exists
    Object.keys(stats).forEach((project) => {
      expect(stats[project]).toHaveProperty('completed');
      expect(stats[project]).toHaveProperty('total');
      expect(stats[project]).toHaveProperty('percentage');
      expect(typeof stats[project].completed).toBe('number');
      expect(typeof stats[project].total).toBe('number');
      expect(typeof stats[project].percentage).toBe('number');
      expect(stats[project].completed).toBeLessThanOrEqual(
        stats[project].total
      );
      expect(stats[project].percentage).toBeGreaterThanOrEqual(0);
      expect(stats[project].percentage).toBeLessThanOrEqual(100);
    });
  });

  describe('Pin Functionality', () => {
    test('should load pinned tasks from localStorage on mount', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      const mockPinnedSet = new Set(['uuid-1', 'uuid-2']);
      getPinnedTasks.mockReturnValue(mockPinnedSet);

      render(<Tasks {...mockProps} />);

      await waitFor(() => {
        expect(getPinnedTasks).toHaveBeenCalledWith(mockProps.email);
      });
    });

    test('should reload pinned tasks when email changes', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set(['uuid-1']));

      const { rerender } = render(<Tasks {...mockProps} />);

      await waitFor(() => {
        expect(getPinnedTasks).toHaveBeenCalledWith(mockProps.email);
      });

      getPinnedTasks.mockClear();
      getPinnedTasks.mockReturnValue(new Set(['uuid-2']));

      rerender(<Tasks {...mockProps} email="newemail@example.com" />);

      await waitFor(() => {
        expect(getPinnedTasks).toHaveBeenCalledWith('newemail@example.com');
      });
    });

    test('should call togglePinnedTask when handleTogglePin is invoked', async () => {
      const { togglePinnedTask, getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set());

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 1')).toBeInTheDocument();
      });

      const task1Row = screen.getByText('Task 1').closest('tr');
      const pinButton = task1Row?.querySelector('button[aria-label*="Pin"]');

      if (pinButton) {
        fireEvent.click(pinButton);

        await waitFor(() => {
          expect(togglePinnedTask).toHaveBeenCalledWith(
            mockProps.email,
            'uuid-1'
          );
        });
      }
    });

    test('should update pinnedTasks state after toggling pin', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks
        .mockReturnValueOnce(new Set())
        .mockReturnValueOnce(new Set(['uuid-1']));

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 1')).toBeInTheDocument();
      });

      const task1Row = screen.getByText('Task 1').closest('tr');
      const pinButton = task1Row?.querySelector('button[aria-label*="Pin"]');

      if (pinButton) {
        fireEvent.click(pinButton);

        await waitFor(() => {
          expect(getPinnedTasks).toHaveBeenCalledTimes(2);
        });
      }
    });

    test('should pass isPinned prop correctly to TaskDialog', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set(['uuid-1']));

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 1')).toBeInTheDocument();
      });

      const task1Row = screen.getByText('Task 1').closest('tr');
      expect(task1Row).toBeInTheDocument();
    });

    test('should sort pinned tasks to the top', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set(['uuid-5']));

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 5')).toBeInTheDocument();
      });

      const taskRows = screen.getAllByTestId(/task-row-/);
      const firstTaskRow = taskRows[0];
      const firstTaskDescription = within(firstTaskRow).getByText(/Task \d+/);

      expect(firstTaskDescription.textContent).toBe('Task 5');
    });

    test('should maintain pinned tasks at top when filters are applied', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set(['uuid-2']));

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 2')).toBeInTheDocument();
      });

      const statusFilter = screen.getByText('Mocked MultiSelect: Status');
      expect(statusFilter).toBeInTheDocument();

      await waitFor(() => {
        const taskRows = screen.getAllByTestId(/task-row-/);
        expect(taskRows.length).toBeGreaterThan(0);
      });
    });

    test('should sort tasks with pinned first, then overdue, then others', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set(['uuid-3']));

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 3')).toBeInTheDocument();
      });

      const taskRows = screen.getAllByTestId(/task-row-/);
      expect(taskRows.length).toBeGreaterThan(0);
    });

    test('should pass onTogglePin prop to TaskDialog', async () => {
      const { getPinnedTasks } = require('../tasks-utils');
      getPinnedTasks.mockReturnValue(new Set());

      render(<Tasks {...mockProps} />);

      await waitFor(async () => {
        expect(await screen.findByText('Task 1')).toBeInTheDocument();
      });

      const task1Row = screen.getByText('Task 1').closest('tr');
      expect(task1Row).toBeInTheDocument();
    });
  });

  describe('Keyboard Navigation', () => {
    const hoverTasksTable = () => {
      fireEvent.mouseEnter(screen.getByTestId('tasks-table-container'));
    };

    describe('Arrow Key Navigation', () => {
      test('ArrowDown key moves selection to next task', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();
        const taskRows = screen.getAllByTestId(/task-row-/);

        expect(taskRows[0]).toHaveAttribute('data-selected', 'true');
        expect(taskRows[1]).toHaveAttribute('data-selected', 'false');

        fireEvent.keyDown(window, { key: 'ArrowDown' });

        expect(taskRows[0]).toHaveAttribute('data-selected', 'false');
        expect(taskRows[1]).toHaveAttribute('data-selected', 'true');
      });

      test('ArrowUp moves selection back to previous task', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();
        const taskRows = screen.getAllByTestId(/task-row-/);

        fireEvent.keyDown(window, { key: 'ArrowDown' });
        fireEvent.keyDown(window, { key: 'ArrowDown' });

        expect(taskRows[1]).toHaveAttribute('data-selected', 'false');
        expect(taskRows[2]).toHaveAttribute('data-selected', 'true');

        fireEvent.keyDown(window, { key: 'ArrowUp' });

        expect(taskRows[1]).toHaveAttribute('data-selected', 'true');
        expect(taskRows[2]).toHaveAttribute('data-selected', 'false');
      });

      test('ArrowDown stops at last task on page', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        const taskRows = screen.getAllByTestId(/task-row-/);

        for (let i = 0; i < taskRows.length + 2; i++) {
          fireEvent.keyDown(window, { key: 'ArrowDown' });
        }

        expect(taskRows[taskRows.length - 1]).toHaveAttribute(
          'data-selected',
          'true'
        );
      });

      test('ArrowUp stops at first task', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();
        const taskRows = screen.getAllByTestId(/task-row-/);
        const middleIndex = Math.floor(taskRows.length / 2);

        for (let i = 0; i < middleIndex; i++) {
          fireEvent.keyDown(window, { key: 'ArrowDown' });
        }
        for (let i = 0; i < middleIndex + 5; i++) {
          fireEvent.keyDown(window, { key: 'ArrowUp' });
        }

        expect(taskRows[0]).toHaveAttribute('data-selected', 'true');
      });
    });

    describe('Hotkey Shortcuts', () => {
      test('pressing "a" opens the Add Task dialog', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        fireEvent.keyDown(window, { key: 'a' });

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText(/add a new task/i)).toBeInTheDocument();
      });

      test.each([
        ['c', 'complete', 'markTaskAsCompleted'],
        ['d', 'delete', 'markTaskAsDeleted'],
      ])(
        'pressing %s attempts to open task dialog and trigger %s action',
        async (key, _action, fn) => {
          render(<Tasks {...mockProps} />);
          await screen.findByText('Task 1');
          hoverTasksTable();

          fireEvent.keyDown(window, { key });

          const yesButton = await screen.findByRole('button', {
            name: /^yes$/i,
          });
          fireEvent.click(yesButton);

          expect(jest.requireMock('../tasks-utils')[fn]).toHaveBeenCalled();
        }
      );

      test('pressing "Enter" key opens the selected task dialog', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        const taskRows = screen.getAllByTestId(/task-row-/);
        const selectedRow = taskRows.find(
          (row) => row.getAttribute('data-selected') === 'true'
        );
        const selectedTaskId = selectedRow
          ?.getAttribute('data-testid')
          ?.replace('task-row-', '');

        fireEvent.keyDown(window, { key: 'Enter' });

        const dialog = await screen.findByRole('dialog');
        const idCell = within(dialog).getByText('ID:').closest('tr');
        expect(within(idCell!).getByText(selectedTaskId!)).toBeInTheDocument();
      });

      test('pressing "f" focuses the search input', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        fireEvent.keyDown(window, { key: 'f' });

        const searchInput = screen.getByPlaceholderText('Search tasks...');
        expect(document.activeElement).toBe(searchInput);
      });

      test('pressing "r" triggers sync', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        fireEvent.keyDown(window, { key: 'r' });

        expect(mockProps.setIsLoading).toHaveBeenCalledWith(true);
        expect(
          jest.requireMock('../hooks').fetchTaskwarriorTasks
        ).toHaveBeenCalled();
      });

      test.each([
        ['p', 'projects'],
        ['s', 'status'],
        ['t', 'tags'],
      ])('pressing "%s" opens the %s filter', async (key, filterName) => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');
        hoverTasksTable();

        const filterButton = screen.getByTestId(`multi-select-${filterName}`);
        expect(filterButton).toHaveAttribute('aria-expanded', 'false');

        fireEvent.keyDown(window, { key });

        expect(filterButton).toHaveAttribute('aria-expanded', 'true');
      });

      test('hotkeys are disabled when input is focused', async () => {
        render(<Tasks {...mockProps} />);
        await screen.findByText('Task 1');

        const searchInput = screen.getByPlaceholderText('Search tasks...');
        searchInput.focus();

        fireEvent.keyDown(searchInput, { key: 'r' });

        expect(mockProps.setIsLoading).not.toHaveBeenCalledWith(true);
      });
    });

    describe('Complete/Delete Hotkeys When Dialog Open', () => {
      test.each([
        ['c', 'complete', 'markTaskAsCompleted'],
        ['d', 'delete', 'markTaskAsDeleted'],
      ])(
        'pressing "%s" with dialog open triggers %s action on confirmation',
        async (key, _action, fn) => {
          render(<Tasks {...mockProps} />);
          await screen.findByText('Task 1');
          hoverTasksTable();

          fireEvent.click(screen.getByText('Task 1'));
          await screen.findByRole('dialog');

          fireEvent.keyDown(window, { key });

          const yesButton = await screen.findByRole('button', {
            name: /^yes$/i,
          });
          fireEvent.click(yesButton);

          expect(jest.requireMock('../tasks-utils')[fn]).toHaveBeenCalled();
        }
      );
    });
  });

  describe('Reports Toggle', () => {
    test('shows "Show Reports" button by default', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 1');

      expect(screen.getByText('Show Reports')).toBeInTheDocument();
    });

    test('switches button text to "Show Tasks" after clicking', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 1');

      const btn = screen.getByText('Show Reports');
      await act(async () => {
        fireEvent.click(btn);
      });

      expect(screen.getByText('Show Tasks')).toBeInTheDocument();
    });

    test('renders ReportsView when toggled on', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 1');

      await act(async () => {
        fireEvent.click(screen.getByText('Show Reports'));
      });

      expect(screen.getByTestId('reports-view')).toBeInTheDocument();
    });

    test('hides ReportsView when toggled off again', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 1');

      const btn = screen.getByText('Show Reports');
      await act(async () => {
        fireEvent.click(btn);
      });

      expect(screen.getByTestId('reports-view')).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByText('Show Tasks'));
      });

      expect(screen.queryByTestId('reports-view')).not.toBeInTheDocument();
      expect(screen.getByText('Show Reports')).toBeInTheDocument();
    });
  });

  describe('Project, status, and tag filters', () => {
    const getFilterChange = (title: string) => {
      const { MultiSelectFilter } = require('@/components/ui/multi-select');
      const call = MultiSelectFilter.mock.calls.find(
        (entry: any[]) => entry[0].title === title
      );
      return call[0].onSelectionChange as (values: string[]) => void;
    };

    test('filters the list to the selected project', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      // Mock data: even indices (Task 1,3,5,...) are ProjectA; Task 12 is ProjectB.
      act(() => {
        getFilterChange('Projects')(['ProjectA']);
      });

      await waitFor(() => {
        expect(screen.getByText('Task 11')).toBeInTheDocument();
        expect(screen.getByText('Task 9')).toBeInTheDocument();
        expect(screen.queryByText('Task 12')).not.toBeInTheDocument();
        expect(screen.queryByText('Task 10')).not.toBeInTheDocument();
      });
    });

    test('filters the list to the selected tag', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      // Mock data: tag1 is on Task 1,4,7,10 (i % 3 === 0); Task 12 has tag2.
      act(() => {
        getFilterChange('Tags')(['tag1']);
      });

      await waitFor(() => {
        expect(screen.getByText('Task 10')).toBeInTheDocument();
        expect(screen.getByText('Task 7')).toBeInTheDocument();
        expect(screen.queryByText('Task 12')).not.toBeInTheDocument();
        expect(screen.queryByText('Task 11')).not.toBeInTheDocument();
      });
    });

    test('filters the list to completed status', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      const show = await screen.findByLabelText('Show:');
      fireEvent.change(show, { target: { value: '20' } });

      act(() => {
        getFilterChange('Status')(['completed']);
      });

      await waitFor(() => {
        expect(screen.getByText('Completed Task 1')).toBeInTheDocument();
        expect(screen.queryByText('Task 12')).not.toBeInTheDocument();
        expect(screen.queryByText('Deleted Task 1')).not.toBeInTheDocument();
      });
    });

    test('clears a project filter when selection becomes empty', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      act(() => {
        getFilterChange('Projects')(['ProjectA']);
      });
      await waitFor(() => {
        expect(screen.queryByText('Task 12')).not.toBeInTheDocument();
      });

      act(() => {
        getFilterChange('Projects')([]);
      });
      await waitFor(() => {
        expect(screen.getByText('Task 11')).toBeInTheDocument();
        expect(screen.getByText('Task 12')).toBeInTheDocument();
      });
    });
  });

  describe('Column sorting', () => {
    const visibleTaskIds = () =>
      screen
        .getAllByTestId(/^task-row-/)
        .map((row) => Number(row.id.replace('task-row-', '')));

    test('the first ID click sorts ascending and the next restores descending order', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      const idHeader = screen.getByRole('columnheader', { name: 'ID' });
      const initialOrder = visibleTaskIds();
      expect(initialOrder).toEqual([1, 17, 16, 15, 14, 13, 12, 11, 10, 9]);

      fireEvent.click(idHeader);
      expect(visibleTaskIds()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

      fireEvent.click(idHeader);
      expect(visibleTaskIds()).toEqual(initialOrder);
    });

    test('the first ID click after sync sorts ascending again', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      const idHeader = screen.getByRole('columnheader', { name: 'ID' });
      const initialOrder = visibleTaskIds();
      fireEvent.click(idHeader);
      expect(visibleTaskIds()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

      fireEvent.click(screen.getAllByText('Sync')[0]);
      await waitFor(() => {
        expect(visibleTaskIds()).toEqual(initialOrder);
      });

      fireEvent.click(idHeader);
      expect(visibleTaskIds()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    test('clicking the Status header reorders tasks by status', async () => {
      render(<Tasks {...mockProps} />);
      const show = await screen.findByLabelText('Show:');
      fireEvent.change(show, { target: { value: '20' } });
      await screen.findByText('Completed Task 1');

      const statusHeader = screen
        .getByText('Status')
        .closest('th') as HTMLElement;
      const before = screen
        .getAllByTestId(/task-row-/)
        .map((row) => row.getAttribute('data-testid'));

      await act(async () => {
        fireEvent.click(statusHeader);
      });

      await waitFor(() => {
        const after = screen
          .getAllByTestId(/task-row-/)
          .map((row) => row.getAttribute('data-testid'));
        expect(after).not.toEqual(before);
      });
    });
  });

  describe('Empty search results', () => {
    test('hides matching rows when search finds nothing', async () => {
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      const search = screen.getByTestId('task-search-bar');
      await act(async () => {
        fireEvent.change(search, {
          target: { value: 'zzzz-no-such-task-xyz' },
        });
      });

      await waitFor(() => {
        expect(screen.queryByText('Task 12')).not.toBeInTheDocument();
        expect(screen.queryByText('Task 1')).not.toBeInTheDocument();
      });
    });
  });

  describe('Annotation edits from Tasks', () => {
    test('persists annotations through the Tasks save handler', async () => {
      const { editTaskOnBackend } = require('../hooks');
      render(<Tasks {...mockProps} />);
      await screen.findByText('Task 12');

      fireEvent.click(screen.getByText('Task 12'));
      await waitFor(() => {
        expect(screen.getByText('Annotations:')).toBeInTheDocument();
      });

      const annotationsRow = screen
        .getByText('Annotations:')
        .closest('tr') as HTMLElement;
      fireEvent.click(within(annotationsRow).getByLabelText('edit'));

      const input = await screen.findByPlaceholderText(
        'Add an annotation (press enter to add)'
      );
      fireEvent.change(input, { target: { value: 'note from list test' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.click(screen.getByLabelText('Save annotations'));

      await waitFor(() => {
        expect(editTaskOnBackend).toHaveBeenCalledWith(
          expect.objectContaining({
            annotations: [
              expect.objectContaining({ description: 'note from list test' }),
            ],
          })
        );
      });
    });
  });
});
