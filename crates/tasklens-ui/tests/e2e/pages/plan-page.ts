import { expect, type Locator, type Page } from "@playwright/test";

/**
 * PlanFixture - The contract for E2E test helpers.
 *
 * This interface defines all actions available to tests via the `plan` fixture.
 * PlanPage implements this interface, ensuring type safety and enabling
 * click-through navigation from test call sites to implementations.
 */
export interface PlanFixture {
  // Core Task Operations
  createTask: (title: string) => Promise<void>;
  addFirstTask: (title: string) => Promise<void>;
  addChild: (title: string) => Promise<void>;
  addSibling: (targetTitle: string, siblingTitle: string) => Promise<void>;
  openTaskEditor: (title: string) => Promise<void>;
  clickMoveButton: () => Promise<void>;
  toggleExpand: (title: string, shouldExpand?: boolean) => Promise<void>;
  completeTask: (title: string) => Promise<void>;
  clearCompletedTasks: () => Promise<void>;
  editTaskTitle: (title: string, newTitle: string) => Promise<void>;
  deleteTask: (title: string, expectedDescendants?: number) => Promise<void>;
  createRoutineTask: (
    title: string,
    config: {
      frequency: string;
      interval: number;
      leadTimeVal: number;
      leadTimeUnit: string;
    },
  ) => Promise<void>;
  refreshDoList: () => Promise<void>;
  advanceTime: (minutes: number) => Promise<void>;
  setDueDate: (dateString: string) => Promise<void>;
  setLeadTime: (value: number, unit: string) => Promise<void>;
  setSequential: (title: string, shouldBeSequential: boolean) => Promise<void>;
  createTaskWithDueDate: (
    title: string,
    config: { dueDate: string; leadTimeVal: number; leadTimeUnit: string },
  ) => Promise<void>;
  createTaskInDoView: (title: string) => Promise<void>;
  openCreateTaskModal: () => Promise<void>;

  // Verification Helpers
  verifyTaskVisible: (title: string) => Promise<void>;
  verifyTaskHidden: (title: string) => Promise<void>;
  verifyTaskCompleted: (title: string) => Promise<void>;
  verifyFocusedByLabel: (label: string) => Promise<void>;
  verifyFieldValue: (label: string, value: string) => Promise<void>;
  verifyElementVisible: (selector: string) => Promise<void>;

  // Mobile Helpers
  mobileDrillDown: (title: string) => Promise<void>;
  mobileNavigateUpLevel: () => Promise<void>;
  mobileVerifyViewTitle: (title: string) => Promise<void>;
  mobileVerifyMobileBottomBar: () => Promise<void>;

  // Move Picker Helpers
  openMovePicker: (title: string) => Promise<void>;
  moveTaskTo: (targetTitle: string) => Promise<void>;
  verifyMovePickerExcludes: (title: string) => Promise<void>;

  // Plan View Specific
  findInPlan: (title: string) => Promise<void>;

  // Search Panel
  openSearch: () => Promise<void>;
  closeSearch: () => Promise<void>;
  searchForTask: (query: string) => Promise<void>;
  clickSearchResult: (title: string) => Promise<void>;
  verifySearchResultVisible: (title: string) => Promise<void>;
  verifySearchResultHidden: (title: string) => Promise<void>;
  verifySearchResultCount: (count: number) => Promise<void>;
  verifySearchPanelOpen: () => Promise<void>;
  verifySearchPanelClosed: () => Promise<void>;
  verifySearchResultShowsPath: (title: string, path: string) => Promise<void>;
  verifyNoSearchResults: () => Promise<void>;
  verifySearchInputFocused: () => Promise<void>;

  // Navigation
  switchToPlanView: () => Promise<void>;
  switchToDoView: () => Promise<void>;

  // Lifecycle / Setup
  primeWithSampleData: () => Promise<void>;
  setupClock: () => Promise<void>;

  // Document Management
  getCurrentDocumentId: () => Promise<string | undefined>;
  createNewDocument: () => Promise<void>;
  switchToDocument: (id: string) => Promise<void>;
  downloadDocument: () => Promise<string>;
  uploadDocument: (filePath: string) => Promise<void>;
  getDetailedDocumentUrl: () => Promise<string>;

  setClock: (now: Date) => Promise<void>;
  closeEditor: () => Promise<void>;
  setTaskDueDate: (dateString: string) => Promise<void>;
  setTaskLeadTime: (value: number, unit: string) => Promise<void>;
  verifyTaskUrgency: (taskTitle: string, urgency: string) => Promise<void>;
  verifyNoDueDateIndicator: (taskTitle: string) => Promise<void>;
  verifyDueDateText: (taskTitle: string, text: string) => Promise<void>;
  verifyDueDateTextContains: (taskTitle: string, part: string) => Promise<void>;
  waitForAppReady: () => Promise<void>;

  // Sync Settings
  openSyncSettings: () => Promise<void>;
  closeSyncSettings: () => Promise<void>;
  setSyncServerUrl: (url: string) => Promise<void>;
  setSyncServerUrlForNextLoad: (url: string) => Promise<void>;
  saveSyncSettings: () => Promise<void>;
  verifySyncServerUrl: (url: string) => Promise<void>;
  verifySyncStatus: (status: string) => Promise<void>;

  setImportance: (value: number) => Promise<void>;
  setEffort: (value: number) => Promise<void>;
  setNotes: (notes: string) => Promise<void>;
  verifyImportance: (expectedValue: string) => Promise<void>;
  verifyEffort: (expectedValue: string) => Promise<void>;
  verifyNotes: (expectedNotes: string) => Promise<void>;
  verifyImportanceLabel: (expectedText: string) => Promise<void>;
  verifyEffortLabel: (expectedText: string) => Promise<void>;

  goto: (path?: string) => Promise<void>;
  evaluate: <T>(fn: () => T) => Promise<T>;

  // Balance View
  switchToBalanceView: () => Promise<void>;
  getBalanceItemCount: () => Promise<number>;
  getBalanceItem: (title: string) => Promise<{
    title: string;
    isStarving: boolean;
    targetPercent: number;
    actualPercent: number;
    desiredCredits: number;
  }>;
  setDesiredCredits: (title: string, value: number) => Promise<void>;
  verifyBalanceItemVisible: (title: string) => Promise<void>;
  verifyBalanceItemStarving: (
    title: string,
    isStarving: boolean,
  ) => Promise<void>;
  verifyBalanceStatus: (
    title: string,
    status: "Starving" | "Balanced",
  ) => Promise<void>;

  // Task ordering in Do view
  getDoListTaskOrder: () => Promise<string[]>;
  getTaskPosition: (title: string) => Promise<number>;
  verifyTaskAppearsBeforeInDoList: (
    firstTask: string,
    secondTask: string,
  ) => Promise<void>;

  // Score trace in Do view
  /** Verifies that a Do list task shows a score label. */
  verifyDoTaskHasScore: (title: string) => Promise<void>;
  /** Opens the score trace view for a task from the Do list. */
  openScoreTrace: (title: string) => Promise<void>;
  /** Verifies the score trace breakdown is visible for a task. */
  verifyScoreTraceBreakdown: (title: string) => Promise<void>;
  /** Verifies the lead time stage label in the score trace. */
  verifyScoreTraceLeadTimeStage: (stage: string) => Promise<void>;
}

/**
 * PlanPage - Implementation of PlanFixture.
 *
 * This class implements all fixture methods. Using `implements PlanFixture` ensures:
 * - TypeScript verifies all interface methods are implemented
 * - Method signatures match exactly
 * - Click-through navigation works from test sites to these implementations
 */
export class PlanPage implements PlanFixture {
  private static readonly MAX_SLIDER_KEY_PRESSES = 300;
  private static readonly MAX_SLIDER_STALL_READS = 3;
  private static readonly MAX_SLIDER_OVERSHOOT_CORRECTIONS = 2;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async waitForAppReady(): Promise<void> {
    await this.page.waitForLoadState("domcontentloaded");

    // Wait for the dev "rebuilt" screen to disappear (safe if it never appeared)
    await this.page
      .getByRole("heading", { name: "Your app is being rebuilt." })
      .waitFor({ state: "hidden", timeout: 30_000 });

    // Wait for the app to signal it is fully initialized
    await expect(this.page.locator('[data-app-state="ready"]')).toBeAttached({
      timeout: 30_000,
    });
  }

  private async getMemoryHeads(): Promise<string> {
    const el = this.page.locator("[data-memory-heads]");
    await expect(el).toBeAttached({ timeout: 5000 });
    return (await el.getAttribute("data-memory-heads")) || "";
  }

  private async waitForPersistence(action: () => Promise<void>): Promise<void> {
    // 1. Capture initial state
    const initialHeads = await this.getMemoryHeads();

    // 2. Perform action
    await action();

    // 3. Wait for Memory Heads to change (sanity check that action worked)
    // This confirms the Store processed the action.
    // We expect heads to change because actions imply mutation.
    await expect(async () => {
      const currentHeads = await this.getMemoryHeads();
      expect(currentHeads).not.toBe(initialHeads);
    }).toPass({ timeout: 15000 });

    // 4. Wait for Consistency: Persisted Heads == Memory Heads
    // This confirms that what represents the current state is safely on disk.
    await expect(async () => {
      const memoryHeads = await this.getMemoryHeads();
      const persistedEl = this.page.locator("[data-persisted-heads]");
      const persistedHeads = await persistedEl.getAttribute(
        "data-persisted-heads",
      );

      expect(persistedHeads).toBe(memoryHeads);
    }).toPass({ timeout: 15000 });
  }

  /**
   * Drives a slider thumb to a target value via keyboard interaction.
   * This avoids relying on removed range inputs or fragile pixel math.
   */
  private async setSliderValue(slider: Locator, target: number): Promise<void> {
    await expect(slider).toBeVisible();
    const epsilon = 0.0001;

    const min = await this.getRequiredSliderNumber(slider, "aria-valuemin");
    const max = await this.getRequiredSliderNumber(slider, "aria-valuemax");
    if (min > max) {
      throw new Error(
        `Slider has invalid range: aria-valuemin (${min}) > aria-valuemax (${max}).`,
      );
    }
    if (target < min - epsilon || target > max + epsilon) {
      throw new Error(
        `Requested slider target ${target} is outside range [${min}, ${max}].`,
      );
    }
    const clampedTarget = Math.min(Math.max(target, min), max);

    await slider.focus();
    let current = await this.getRequiredSliderNumber(slider, "aria-valuenow");

    if (Math.abs(max - min) <= epsilon) {
      // Defensive check: a well-formed degenerate slider should already be at min/max.
      if (Math.abs(current - clampedTarget) <= epsilon) {
        return;
      }
      throw new Error(
        `Slider has a degenerate range (min=max=${min}) and cannot move from ${current} to ${clampedTarget}.`,
      );
    }

    if (Math.abs(current - clampedTarget) <= epsilon) {
      return;
    }

    let stallReads = 0;
    let overshootCorrections = 0;
    for (
      let attempts = 0;
      attempts < PlanPage.MAX_SLIDER_KEY_PRESSES;
      attempts += 1
    ) {
      // Direction is recomputed from live state each iteration so it can adapt after
      // retries/corrections rather than assuming strictly monotonic movement.
      const direction = clampedTarget > current ? "ArrowRight" : "ArrowLeft";
      await slider.press(direction);
      const next = await this.getSliderNumber(slider, "aria-valuenow");
      if (next === null) {
        stallReads += 1;
        if (stallReads >= PlanPage.MAX_SLIDER_STALL_READS) {
          throw new Error(
            `Slider aria-valuenow became unreadable while targeting ${clampedTarget}. Last known value: ${current}.`,
          );
        }
        continue;
      }

      if (Math.abs(next - clampedTarget) <= epsilon) {
        return;
      }

      if (Math.abs(next - current) <= epsilon) {
        stallReads += 1;
        if (stallReads >= PlanPage.MAX_SLIDER_STALL_READS) {
          throw new Error(
            `Slider did not move while targeting ${clampedTarget}. Current value: ${current}.`,
          );
        }
        continue;
      }

      stallReads = 0;

      const movedAwayFromTarget =
        Math.abs(next - clampedTarget) > Math.abs(current - clampedTarget);
      if (movedAwayFromTarget) {
        overshootCorrections += 1;
        if (overshootCorrections > PlanPage.MAX_SLIDER_OVERSHOOT_CORRECTIONS) {
          throw new Error(
            `Slider target ${clampedTarget} is not reachable at this step granularity (oscillation detected between ${current} and ${next}).`,
          );
        }

        // If we overshoot, move one step back so we settle on the nearest reachable value.
        const reverseDirection =
          direction === "ArrowRight" ? "ArrowLeft" : "ArrowRight";
        await slider.press(reverseDirection);

        const corrected = await this.getRequiredSliderNumber(
          slider,
          "aria-valuenow",
        );
        if (Math.abs(corrected - clampedTarget) <= epsilon) {
          return;
        }

        const correctedDistance = Math.abs(corrected - clampedTarget);
        const currentDistance = Math.abs(current - clampedTarget);
        if (correctedDistance >= currentDistance - epsilon) {
          if (
            overshootCorrections >= PlanPage.MAX_SLIDER_OVERSHOOT_CORRECTIONS
          ) {
            throw new Error(
              `Slider target ${clampedTarget} is not reachable at this step granularity (settles at ${corrected} from current ${current}).`,
            );
          }
          current = corrected;
          continue;
        }

        overshootCorrections = 0;
        current = corrected;
        continue;
      }

      overshootCorrections = 0;
      current = next;
    }

    throw new Error(
      `Slider did not reach ${clampedTarget} within ${PlanPage.MAX_SLIDER_KEY_PRESSES} key presses.`,
    );
  }

  /** Reads a numeric ARIA slider attribute, returning null when absent or invalid. */
  private async getSliderNumber(
    slider: Locator,
    attribute: "aria-valuemin" | "aria-valuemax" | "aria-valuenow",
  ): Promise<number | null> {
    const raw = await slider.getAttribute(attribute);
    if (raw === null) {
      return null;
    }

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }

  /** Reads a required numeric ARIA slider attribute, throwing when absent or invalid. */
  private async getRequiredSliderNumber(
    slider: Locator,
    attribute: "aria-valuemin" | "aria-valuemax" | "aria-valuenow",
  ): Promise<number> {
    const value = await this.getSliderNumber(slider, attribute);
    if (value === null) {
      throw new Error(
        `Slider attribute ${attribute} is missing or non-numeric on ${await slider.evaluate((el) => el.outerHTML)}.`,
      );
    }
    return value;
  }

  // --- Core Task Operations ---

  async createTask(title: string): Promise<void> {
    const addFirst = this.page.getByRole("button", { name: "Add First Task" });
    const appendRow = this.page.getByTestId("append-row-button");
    const addTop = this.page.getByLabel("Add Task at Top");

    let usedModal = false;
    if (await addFirst.isVisible()) {
      await addFirst.click();
      usedModal = true;
    } else if (await appendRow.isVisible()) {
      await appendRow.click();
      usedModal = true;
    } else if (await addTop.isVisible()) {
      await addTop.click();
      usedModal = true;
    }

    if (usedModal) {
      const modal = this.page.getByRole("dialog");
      const titleInput = modal.getByLabel("Title");
      await titleInput.fill(title);
      await this.waitForPersistence(async () => {
        await modal
          .getByRole("button", { name: /Save Changes|Create Task/ })
          .click();
      });
      await expect(modal).toBeHidden();
    } else {
      const input = this.page
        .getByTestId("plan-task-input")
        .getByPlaceholder("Add a new task...");
      await expect(input).toBeVisible();
      await input.fill(title);
      await this.waitForPersistence(async () => {
        await input.press("Enter");
      });
    }

    await this.waitForAppReady();
    // Wait for creation
    await expect(
      this.page
        .locator(`[data-testid="task-item"]`, { hasText: title })
        .first(),
    ).toBeVisible();
  }

  async createTaskInDoView(title: string): Promise<void> {
    await this.switchToDoView();
    const input = this.page
      .getByTestId("do-task-input")
      .getByPlaceholder("Add a new task...");
    await expect(input).toBeVisible();
    await input.fill(title);
    await this.page.keyboard.press("Enter");

    await expect(this.page.getByText(title).first()).toBeVisible();
  }

  async openCreateTaskModal(): Promise<void> {
    const addFirst = this.page.getByRole("button", { name: "Add First Task" });
    const addTop = this.page.getByLabel("Add Task at Top");

    if (await addFirst.isVisible()) {
      await addFirst.click();
    } else if (await addTop.isVisible()) {
      await addTop.click();
    } else {
      // If none of those, maybe we are in Plan view with many tasks.
      // Try finding the first task and adding a sibling if that's easier,
      // but "Add Task at Top" should be there on mobile/desktop headers.
      // Let's try to find ANY add task button.
      throw new Error("Could not find a button to open Create Task modal");
    }

    const modal = this.page.getByRole("dialog", { name: "Create Task" });
    await expect(modal).toBeVisible({ timeout: 5000 });
  }

  async addFirstTask(title: string): Promise<void> {
    await this.createTask(title);
  }

  async addChild(title: string): Promise<void> {
    const editModal = this.page.getByRole("dialog", { name: "Edit Task" });
    if (await editModal.isVisible()) {
      await editModal.getByRole("button", { name: "Add Child" }).click();
    } else {
      // Fallback: If no editor, we'd need the parent title passed in.
      // For now, these steps usually follow "open editor for parent".
      throw new Error(
        "addChild expects Task Editor to be open for the parent task.",
      );
    }

    // Expect "Create Task" modal to appear
    const createModal = this.page.getByRole("dialog", { name: "Create Task" });
    await expect(createModal).toBeVisible({ timeout: 3000 });

    await createModal.getByLabel("Title").fill(title);
    await createModal.getByRole("button", { name: "Create Task" }).click();
    await expect(createModal).not.toBeVisible();
    await this.waitForAppReady();

    const child = this.page.getByText(title, { exact: true }).first();
    await expect(child).toBeVisible();
  }

  async addSibling(targetTitle: string, siblingTitle: string): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"][data-depth]`, {
        hasText: targetTitle,
      })
      .first();

    await expect(row).toBeVisible({ timeout: 5000 });

    const depthAttr = await row.getAttribute("data-depth");
    const isRoot = depthAttr === "0";

    if (isRoot) {
      const input = this.page
        .getByTestId("plan-task-input")
        .getByPlaceholder("Add a new task...");
      await expect(input).toBeVisible();
      await input.fill(siblingTitle);
      await this.page.keyboard.press("Enter");
    } else {
      // Non-root sibling: Hover and click "Add Subtask" on PARENT.
      // But we don't know parent here. This is a limitation.
      // For now, BDD tests mainly add siblings to root.
      throw new Error(
        `Add Sibling not implemented for non-root tasks in Dioxus UI yet. Target: ${targetTitle} (depth: ${depthAttr})`,
      );
    }

    await this.waitForAppReady();
    await expect(
      this.page.getByText(siblingTitle, { exact: true }).first(),
    ).toBeVisible();
  }

  async openTaskEditor(title: string): Promise<void> {
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });

    if (await modal.isVisible()) {
      const titleInput = modal.locator("#task-title-input");
      const currentTitle = await titleInput.inputValue();
      if (currentTitle === title) {
        return; // Already open
      }
      // If open but wrong title, validation or close logic would go here.
      // For now, assume we might need to close it or just click the other task (which might close it).
      // Let's press escape to close it to be safe.
      await this.page.keyboard.press("Escape");
      await expect(modal).not.toBeVisible();
    }

    // Retry loop: If task not found, try navigating up (up to 5 levels)
    // This handles cases where we are drilled down into a child task, but we want to edit the parent
    // (which is now in the header/breadcrumb and not in the list).
    // Previously we had a retry loop here to navigate up breadcrumbs.
    // Breadcrumbs are removed, so we now rely on the flat list view.

    // Final attempt (or failure if loop exhausted)
    const finalRow = this.page
      .locator(`[data-testid="task-item"]`, { hasText: title })
      .first();
    await finalRow.waitFor({ state: "visible" });
    const titleCell = finalRow.getByTestId("task-title").first();
    await expect(titleCell).toBeVisible();
    await titleCell.click();
    await expect(modal).toBeVisible();
  }

  async clickMoveButton(): Promise<void> {
    await this.page.getByRole("button", { name: "Move", exact: true }).click();
  }

  async toggleExpand(
    title: string,
    shouldExpand: boolean = true,
  ): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"]`, { hasText: title })
      .first();
    await expect(row).toBeVisible({ timeout: 5000 });

    const toggle = row.getByLabel("Toggle expansion");

    // If the toggle isn't visible, the task might not have children yet (or just got its first one)
    // Wait for the UI to update if we expect it to have children.
    if (shouldExpand) {
      try {
        await toggle.waitFor({ state: "visible", timeout: 2000 });
      } catch (error) {
        // It's acceptable for the toggle to not appear if the task has no children.
        // We proceed and let the next `if (await toggle.isVisible())` handle it.
        // We only ignore timeout errors, to not mask other issues.
        if (error instanceof Error && error.name !== "TimeoutError") {
          throw error;
        }
      }
    }

    if (await toggle.isVisible()) {
      const isExpanded =
        (await toggle.getAttribute("data-expanded")) === "true";
      if (isExpanded !== shouldExpand) {
        await toggle.click();
        await this.waitForAppReady();
      }
    }
  }

  async completeTask(title: string): Promise<void> {
    const taskRow = this.page
      .locator(`[data-testid="task-item"]`, { hasText: title })
      .first();

    const checkbox = taskRow.getByRole("checkbox");
    await checkbox.click();
  }

  async clearCompletedTasks(): Promise<void> {
    await this.switchToDoView();
    await this.page.getByRole("button", { name: "Refresh" }).click();
  }

  async editTaskTitle(title: string, newTitle: string): Promise<void> {
    await this.openTaskEditor(title);
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });
    // Focus might be stolen by Dialog focus trap
    await modal.getByLabel("Title").fill(newTitle);
    await this.waitForPersistence(async () => {
      await modal.getByRole("button", { name: "Save Changes" }).click();
    });
    await expect(modal).not.toBeVisible();
  }

  async deleteTask(title: string, expectedDescendants?: number): Promise<void> {
    await this.openTaskEditor(title);
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });

    // Setup dialog handler for cascade confirm
    this.page.once("dialog", (dialog) => {
      if (expectedDescendants !== undefined) {
        expect(dialog.message()).toContain(
          `${expectedDescendants} descendants`,
        );
      }
      dialog.accept();
    });

    await modal.getByRole("button", { name: "Delete" }).click();
    await expect(modal).not.toBeVisible();
  }

  async createRoutineTask(
    title: string,
    config: {
      frequency: string;
      interval: number;
      leadTimeVal: number;
      leadTimeUnit: string;
    },
  ): Promise<void> {
    await this.createTask(title);
    await this.openTaskEditor(title);

    // Select "Routinely" first to reveal repetition fields
    await this.selectCustomOption("#schedule-type-select", "Routinely");

    // Map frequency values to labels
    const freqLabels: Record<string, string> = {
      minutes: "Minutes",
      hours: "Hours",
      daily: "Daily",
    } as const;
    const optionName = freqLabels[config.frequency] || "Daily";

    // Select the option
    await this.selectCustomOption("#repetition-frequency-select", optionName);

    // Fill Interval "Every X units"
    await this.page
      .locator("#repetition-interval-input")
      .fill(config.interval.toString());

    // Fill Lead Time
    await this.page
      .locator("#lead-time-scalar-input")
      .fill(config.leadTimeVal.toString());

    // "Unit" Select for Lead Time
    await this.selectCustomOption(
      "#lead-time-unit-select",
      config.leadTimeUnit,
    );

    // Save
    await this.page.getByRole("button", { name: "Save Changes" }).click();
    await expect(
      this.page.getByRole("dialog", { name: "Edit Task" }),
    ).not.toBeVisible();
  }

  async refreshDoList(): Promise<void> {
    await this.page.getByRole("button", { name: "Refresh" }).click();
  }

  async advanceTime(minutes: number): Promise<void> {
    // This requires that the page clock is installed and controllable.
    // We assume the test runner or fixture handles install(), or we try to fastForward.
    await this.page.clock.fastForward(minutes * 60 * 1000);
  }

  async setDueDate(dateString: string): Promise<void> {
    // Assumes the Task Editor modal is already open
    const input = this.page.getByTestId("date-input");
    await input.fill(dateString);
    await expect(input).toHaveValue(dateString);
    await input.blur();
  }

  async selectCustomOption(
    selector: string,
    optionLabel: string,
  ): Promise<void> {
    const trigger = this.page.locator(selector);
    const listboxId = await trigger.getAttribute("aria-controls");
    await trigger.click();

    if (listboxId) {
      await this.page
        .locator(`#${listboxId}`)
        .getByRole("option", { name: optionLabel })
        .click();
    } else {
      // Fallback if aria-controls is missing
      await this.page
        .locator('[role="listbox"]:visible')
        .getByRole("option", { name: optionLabel })
        .last()
        .click();
    }
  }

  async setLeadTime(value: number, unit: string): Promise<void> {
    // Assumes the Task Editor modal is already open
    await this.page.locator("#lead-time-scalar-input").fill(value.toString());
    await this.selectCustomOption("#lead-time-unit-select", unit);
  }

  async setTaskDueDate(dateString: string): Promise<void> {
    // Ensure Schedule Type is set to "Due Date" so the field is visible
    await this.selectCustomOption("#schedule-type-select", "Due Date");
    await this.setDueDate(dateString);
  }

  async setTaskLeadTime(value: number, unit: string): Promise<void> {
    await this.setLeadTime(value, unit);
  }

  async createTaskWithDueDate(
    title: string,
    config: { dueDate: string; leadTimeVal: number; leadTimeUnit: string },
  ): Promise<void> {
    await this.createTask(title);
    await this.openTaskEditor(title);
    await this.setDueDate(config.dueDate);
    await this.setLeadTime(config.leadTimeVal, config.leadTimeUnit);
    await this.page.getByRole("button", { name: "Save Changes" }).click();
    await expect(
      this.page.getByRole("dialog", { name: "Edit Task" }),
    ).not.toBeVisible();
  }

  async setSequential(
    title: string,
    shouldBeSequential: boolean,
  ): Promise<void> {
    await this.openTaskEditor(title);
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });
    const toggle = modal.getByLabel("Sequential Project");

    const isChecked = await toggle.isChecked();
    if (isChecked !== shouldBeSequential) {
      // For Mantine switches, clicking the label text is more reliable
      const label = modal
        .locator("label")
        .filter({ hasText: "Sequential Project" });
      await label.dispatchEvent("click", { bubbles: true });
    }

    const saveButton = modal.getByRole("button", {
      name: /Save Changes|Create Task/,
    });
    await saveButton.scrollIntoViewIfNeeded();
    await saveButton.click({ force: true });
    await expect(modal).not.toBeVisible();
  }

  // --- Verification Helpers ---

  async verifyTaskVisible(title: string): Promise<void> {
    await expect(
      this.page.getByText(title, { exact: true }).first(),
    ).toBeVisible();
  }

  async verifyTaskHidden(title: string): Promise<void> {
    await expect(
      this.page.getByText(title, { exact: true }).first(),
    ).toBeHidden();
  }

  async verifyTaskCompleted(title: string, timeout = 5000): Promise<void> {
    const taskRow = this.page
      .locator(`[data-testid="task-item"]`, { hasText: title })
      .first();
    const titleText = taskRow.getByText(title).first();

    await expect(taskRow).toBeVisible({ timeout });
    await expect(titleText).toHaveCSS("text-decoration-line", "line-through", {
      timeout,
    });
  }

  async verifyFocusedByLabel(label: string): Promise<void> {
    await expect(this.page.getByLabel(label)).toBeFocused();
  }

  async verifyFieldValue(label: string, value: string): Promise<void> {
    const locator = this.page.getByLabel(label, { exact: true });
    const tagName = await locator.evaluate((el) => el.tagName.toLowerCase());
    if (tagName === "button") {
      await expect(locator).toHaveText(new RegExp(value));
    } else {
      await expect(locator).toHaveValue(value);
    }
  }

  async verifyElementVisible(label: string): Promise<void> {
    await expect(this.page.getByLabel(label, { exact: true })).toBeVisible();
  }

  // --- Navigation ---

  async switchToPlanView(): Promise<void> {
    await this.waitForAppReady();
    await this.page
      .locator("nav, footer, .navbar")
      .getByText("Plan")
      .last()
      .click();
    await this.waitForAppReady();
  }

  async switchToDoView(): Promise<void> {
    await this.waitForAppReady();
    await this.page
      .locator("nav, footer, .navbar")
      .getByText("Do")
      .last()
      .click();
    await this.waitForAppReady();
  }

  // --- Move Picker Helpers ---

  async openMovePicker(title: string): Promise<void> {
    // Open task editor then click Move button
    await this.openTaskEditor(title);
    await this.clickMoveButton();
    await expect(
      this.page.getByRole("dialog", { name: /^Move "/ }),
    ).toBeVisible();
  }

  async moveTaskTo(targetTitle: string): Promise<void> {
    const picker = this.page.getByRole("dialog", { name: /^Move "/ });
    await picker.getByText(targetTitle, { exact: true }).click();
  }

  /**
   * Presses the backdrop at the spot where the editor's "Delete Task" button is
   * underneath. Taps where the device has touch, because a tap's click goes to
   * whatever is on top when the finger lifts.
   */
  async pressMovePickerBackdropOverDelete(): Promise<void> {
    const box = await this.page
      .getByTestId("task-editor-panel")
      .getByRole("button", { name: "Delete Task", exact: true })
      .boundingBox();
    if (!box) throw new Error("Delete Task button is not visible");
    const position = {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    };

    const backdrop = this.page.getByTestId("dialog-backdrop");
    if (await this.page.evaluate(() => navigator.maxTouchPoints > 0)) {
      await backdrop.tap({ position });
    } else {
      await backdrop.click({ position });
    }
  }

  async pressMovePickerTitle(): Promise<void> {
    await this.page
      .getByRole("dialog", { name: /^Move "/ })
      .getByRole("heading")
      .click();
  }

  async pressEscape(): Promise<void> {
    await this.page.keyboard.press("Escape");
  }

  async verifyMovePickerClosedOverEditor(): Promise<void> {
    await expect(
      this.page.getByRole("dialog", { name: /^Move "/ }),
    ).toHaveCount(0);
    await expect(
      this.page.getByRole("dialog", { name: "Edit Task" }),
    ).toBeVisible();
  }

  async verifyMovePickerExcludes(title: string): Promise<void> {
    // Verify a task is NOT visible as a valid move target (cycle prevention)
    const picker = this.page.getByRole("dialog", { name: /^Move "/ });
    const target = picker.getByText(title, { exact: true });
    await expect(target).not.toBeVisible();
  }

  // --- Plan View Specific ---

  async findInPlan(title: string): Promise<void> {
    await this.openTaskEditor(title);
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });
    await modal.getByRole("button", { name: "Find in Plan" }).click();
    await expect(modal).not.toBeVisible();
  }

  // --- Lifecycle / Setup ---

  async setupClock(): Promise<void> {
    try {
      await this.page.clock.install();
    } catch (e: unknown) {
      if (!(e instanceof Error && e.message?.includes("already installed"))) {
        throw e;
      }
    }
  }

  async primeWithSampleData(): Promise<void> {
    await this.waitForAppReady();
    await this.page.waitForFunction(() => {
      const seedSampleData = Reflect.get(window, "tasklensSeedSampleData");
      return typeof seedSampleData === "function";
    });
    await this.waitForPersistence(async () => {
      await this.page.evaluate(async () => {
        const seedSampleData = Reflect.get(window, "tasklensSeedSampleData");
        if (typeof seedSampleData !== "function") {
          throw new Error("tasklensSeedSampleData is not available on window");
        }
        await seedSampleData();
      });
    });
    await this.waitForAppReady();
    // Ensure the app is loaded by waiting for the Plan heading
    await expect(
      this.page.getByRole("heading", { name: "Plan" }),
    ).toBeVisible();
  }

  // --- Document Management ---

  private async openSettingsPage(): Promise<void> {
    await this.page.getByTestId("settings-button").click();
    await expect(this.page.getByTestId("settings-page")).toBeVisible();
  }

  private async closeSettingsPage(): Promise<void> {
    await this.page.getByTestId("close-settings").click();
    await this.waitForAppReady();
  }

  async getCurrentDocumentId(): Promise<string | undefined> {
    await this.openSettingsPage();

    const settingsPage = this.page.getByTestId("settings-page");
    const id = await settingsPage.getByTestId("full-document-id").textContent();

    await this.closeSettingsPage();

    return id?.trim() || undefined;
  }

  async createNewDocument(): Promise<void> {
    await this.openSettingsPage();

    const settingsPage = this.page.getByTestId("settings-page");

    await this.waitForPersistence(async () => {
      await settingsPage.getByTestId("new-document-button").click();
    });

    await this.closeSettingsPage();
  }

  async switchToDocument(id: string): Promise<void> {
    await this.openSettingsPage();

    const settingsPage = this.page.getByTestId("settings-page");

    // Click "Enter ID" to reveal input
    const toggleBtn = settingsPage.getByTestId("toggle-enter-id-button");
    if ((await toggleBtn.textContent()) === "Enter ID") {
      await toggleBtn.click();
    }

    // Fill the ID
    const input = settingsPage.getByTestId("document-id-input");
    await input.fill(id);

    // Click "Load Document"
    await settingsPage.getByTestId("load-document-button").click();

    await this.closeSettingsPage();
  }

  // --- Clock Control ---

  async setClock(now: Date): Promise<void> {
    await this.setupClock();
    await this.page.clock.setFixedTime(now);
  }

  // --- UI Helpers ---

  async closeEditor(): Promise<void> {
    const modal = this.page.getByRole("dialog", { name: "Edit Task" });
    if (await modal.isVisible()) {
      await modal.getByRole("button", { name: "Save Changes" }).click();
      await expect(modal).not.toBeVisible();
    }
  }

  // --- Verification ---

  async verifyTaskUrgency(taskTitle: string, urgency: string): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"]`, { hasText: taskTitle })
      .first();
    const normalizedUrgency =
      urgency.charAt(0).toUpperCase() + urgency.slice(1).toLowerCase();

    const badge = row.locator(
      `[data-testid="urgency-badge"][data-urgency="${normalizedUrgency}"]`,
    );

    if (normalizedUrgency === "None") {
      await expect(badge).toBeHidden();
    } else {
      await expect(badge).toBeVisible();
    }
  }

  async verifyNoDueDateIndicator(taskTitle: string): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"]`, { hasText: taskTitle })
      .first();
    // Badges have data-testid="urgency-badge"
    await expect(
      row.locator('[data-testid="urgency-badge"]'),
    ).not.toBeVisible();
  }

  async verifyDueDateText(
    taskTitle: string,
    expectedText: string,
  ): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"]`, { hasText: taskTitle })
      .first();
    const rowText = row.getByText(expectedText, { exact: true });
    await expect(rowText).toBeVisible();
  }

  async verifyDueDateTextContains(
    taskTitle: string,
    part: string,
  ): Promise<void> {
    const row = this.page
      .locator(`[data-testid="task-item"]`, { hasText: taskTitle })
      .first();
    const rowText = row.getByText(part, { exact: false });
    await expect(rowText).toBeVisible();
  }

  // --- Sync Settings ---

  async openSyncSettings(): Promise<void> {
    const indicator = this.page.getByTestId("sync-status-button");
    await indicator.click();
    await expect(this.page.getByText("Sync Settings")).toBeVisible();
  }

  async closeSyncSettings(): Promise<void> {
    const indicator = this.page.getByTestId("sync-status-button");
    await indicator.click();
    await expect(this.page.getByText("Sync Settings")).toBeHidden();
  }

  async setSyncServerUrl(url: string): Promise<void> {
    const input = this.page.getByTestId("sync-server-url-input");
    await input.fill(url);
  }

  /**
   * Sets the sync URL directly in localStorage before the next navigation.
   * This avoids UI-triggered reload timing in tests that are not validating settings UX.
   */
  async setSyncServerUrlForNextLoad(url: string): Promise<void> {
    await this.page.addInitScript((value: string) => {
      window.localStorage.setItem(
        "tasklens_sync_server_url",
        JSON.stringify(value),
      );
    }, url);
  }

  async saveSyncSettings(): Promise<void> {
    await this.page.getByRole("button", { name: "Save & Reconnect" }).click();
    // Saving reloads the page
    await this.waitForAppReady();
  }

  async verifySyncServerUrl(url: string): Promise<void> {
    const input = this.page.getByTestId("sync-server-url-input");
    await expect(input).toHaveValue(url);
  }

  async verifySyncStatus(status: string): Promise<void> {
    const button = this.page.getByTestId("sync-status-button");
    await expect(button).toContainText(status, { timeout: 15000 });
  }

  async downloadDocument(): Promise<string> {
    await this.openSettingsPage();

    const settingsPage = this.page.getByTestId("settings-page");

    // Setup download listener
    const downloadPromise = this.page.waitForEvent("download");

    await settingsPage.getByTestId("download-document-button").click();

    const download = await downloadPromise;
    await this.closeSettingsPage();

    // Get path or safe fallback
    let path = await download.path();
    if (!path) {
      const fs = await import("node:fs");
      const tempDir = (await fs.promises.stat("/tmp").catch(() => null))
        ? "/tmp"
        : ".";
      const tempPath = `${tempDir}/tasklens_download_${Date.now()}.automerge`;
      await download.saveAs(tempPath);
      path = tempPath;
    }

    return path;
  }

  async uploadDocument(filePath: string): Promise<void> {
    await this.waitForAppReady();
    await this.openSettingsPage();

    const settingsPage = this.page.getByTestId("settings-page");

    const fileInput = settingsPage.locator(
      'input[type="file"][data-testid="document-upload-input"]',
    );
    await expect(fileInput).toBeAttached();

    await this.waitForPersistence(async () => {
      await fileInput.setInputFiles(filePath);
    });

    await this.closeSettingsPage();
  }

  async getDetailedDocumentUrl(): Promise<string> {
    return await this.page.evaluate(() => {
      // The key defined in crates/tasklens-store/src/storage.rs is "tasklens_active_doc_id"
      const raw = localStorage.getItem("tasklens_active_doc_id");
      if (!raw) return "";
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    });
  }

  async goto(path = "/"): Promise<void> {
    await this.page.goto(path);
    await this.waitForAppReady();
  }

  async evaluate<T>(fn: () => T): Promise<T> {
    return await this.page.evaluate(fn);
  }

  // --- Search Panel ---

  async openSearch(): Promise<void> {
    await this.page.getByTestId("search-button").click();
    await expect(this.page.getByTestId("search-panel")).toHaveAttribute(
      "data-open",
      "true",
    );
  }

  async closeSearch(): Promise<void> {
    await this.page.getByTestId("search-close").click();
  }

  async searchForTask(query: string): Promise<void> {
    const input = this.page.getByTestId("search-input");
    await expect(input).toBeVisible();
    await input.fill(query);
  }

  async clickSearchResult(title: string): Promise<void> {
    const result = this.page
      .getByTestId("search-result")
      .filter({ hasText: title })
      .first();
    await expect(result).toBeVisible();
    await result.click();
  }

  async verifySearchResultVisible(title: string): Promise<void> {
    const result = this.page
      .getByTestId("search-result")
      .filter({ hasText: title })
      .first();
    await expect(result).toBeVisible();
  }

  async verifySearchResultHidden(title: string): Promise<void> {
    const results = this.page
      .getByTestId("search-result")
      .filter({ hasText: title });
    await expect(results).toHaveCount(0);
  }

  async verifySearchResultCount(count: number): Promise<void> {
    await expect(this.page.getByTestId("search-result")).toHaveCount(count);
  }

  async verifySearchPanelOpen(): Promise<void> {
    await expect(this.page.getByTestId("search-panel")).toHaveAttribute(
      "data-open",
      "true",
    );
  }

  async verifySearchPanelClosed(): Promise<void> {
    await expect(this.page.getByTestId("search-panel")).toHaveAttribute(
      "data-open",
      "false",
    );
  }

  async verifySearchResultShowsPath(
    title: string,
    path: string,
  ): Promise<void> {
    const result = this.page
      .getByTestId("search-result")
      .filter({ hasText: title })
      .first();
    await expect(result).toBeVisible();
    await expect(result).toContainText(path);
  }

  async verifyNoSearchResults(): Promise<void> {
    await expect(this.page.getByText("No tasks found")).toBeVisible();
  }

  async verifySearchInputFocused(): Promise<void> {
    const input = this.page.getByTestId("search-input");
    await expect(input).toBeFocused();
  }

  // --- Mobile Specifics ---

  async mobileVerifyMobileBottomBar(): Promise<void> {
    // Check if the navbar is present and visible (on mobile it's usually at the bottom or top depending on layout)
    // Based on the snapshot, it seems to be standard navigation buttons.
    // We'll verify the main nav items exist.
    const nav = this.page.locator(".navbar");
    await expect(nav).toBeVisible();
    await expect(nav.getByText("Plan")).toBeVisible();
    await expect(nav.getByText("Do")).toBeVisible();
    await expect(nav.getByText("Balance")).toBeVisible();
  }

  async mobileDrillDown(_taskTitle: string): Promise<void> {
    throw new Error("mobileDrillDown is not implemented in the UI");
  }

  async mobileVerifyViewTitle(_title: string): Promise<void> {
    throw new Error("mobileVerifyViewTitle is not implemented in the UI");
  }

  async mobileNavigateUpLevel(): Promise<void> {
    throw new Error("mobileNavigateUpLevel is not implemented in the UI");
  }

  async setImportance(value: number): Promise<void> {
    await this.setSliderValue(
      this.page.locator('#importance-input [role="slider"]').first(),
      value,
    );
  }

  async setEffort(value: number): Promise<void> {
    await this.setSliderValue(
      this.page.locator('#effort-input [role="slider"]').first(),
      value,
    );
  }

  async setNotes(notes: string): Promise<void> {
    await this.page.locator("#notes-input").fill(notes);
  }

  async verifyImportance(expectedValue: string): Promise<void> {
    await expect(
      this.page.locator('#importance-input [role="slider"]').first(),
    ).toHaveAttribute("aria-valuenow", expectedValue);
  }

  async verifyEffort(expectedValue: string): Promise<void> {
    await expect(
      this.page.locator('#effort-input [role="slider"]').first(),
    ).toHaveAttribute("aria-valuenow", expectedValue);
  }

  async setPlace(name: string): Promise<void> {
    await this.selectCustomOption("#place-select", name);
  }

  async verifyPlace(expectedName: string): Promise<void> {
    await expect(this.page.locator("#place-select")).toHaveText(expectedName);
  }

  async verifyNotes(expectedNotes: string): Promise<void> {
    await expect(this.page.locator("#notes-input")).toHaveValue(expectedNotes);
  }

  async verifyImportanceLabel(expectedText: string): Promise<void> {
    await expect(
      this.page.getByText(`Importance: ${expectedText}`),
    ).toBeVisible();
  }

  async verifyEffortLabel(expectedText: string): Promise<void> {
    await expect(this.page.getByText(`Effort (${expectedText})`)).toBeVisible();
  }

  // --- Balance View ---

  async switchToBalanceView(): Promise<void> {
    await this.page.getByRole("menuitem", { name: "Balance" }).click();
    await expect(this.page).toHaveURL(/\/balance/);
  }

  async getBalanceItemCount(): Promise<number> {
    return await this.page.getByTestId("balance-item").count();
  }

  async getBalanceItem(title: string): Promise<{
    title: string;
    isStarving: boolean;
    targetPercent: number;
    actualPercent: number;
    desiredCredits: number;
  }> {
    const item = this.page
      .getByTestId("balance-item")
      .filter({ hasText: title })
      .first();
    await expect(item).toBeVisible();

    const starvingAttr = await item.getAttribute("data-starving");
    const isStarving = starvingAttr === "true";

    // Parse percentages from text like "Target: 50%"
    const targetText = await item.getByText(/Target:/).textContent();
    const actualText = await item.getByText(/Actual:/).textContent();

    const targetPercent = parseInt(targetText?.match(/(\d+)%/)?.[1] || "0", 10);
    const actualPercent = parseInt(actualText?.match(/(\d+)%/)?.[1] || "0", 10);

    const desiredCredits = await this.getRequiredSliderNumber(
      item.getByRole("slider").first(),
      "aria-valuenow",
    );

    return {
      title,
      isStarving,
      targetPercent,
      actualPercent,
      desiredCredits,
    };
  }

  async setDesiredCredits(title: string, value: number): Promise<void> {
    const item = this.page
      .getByTestId("balance-item")
      .filter({ hasText: title })
      .first();
    await expect(item).toBeVisible();

    await this.setSliderValue(item.getByRole("slider").first(), value);
  }

  async verifyBalanceItemVisible(title: string): Promise<void> {
    const item = this.page
      .getByTestId("balance-item")
      .filter({ hasText: title })
      .first();
    await expect(item).toBeVisible();
  }

  async verifyBalanceItemStarving(
    title: string,
    isStarving: boolean,
  ): Promise<void> {
    const item = this.page
      .getByTestId("balance-item")
      .filter({ hasText: title })
      .first();
    await expect(item).toBeVisible();
    await expect(item).toHaveAttribute("data-starving", isStarving.toString());
  }

  async verifyBalanceStatus(
    title: string,
    status: "Starving" | "Balanced",
  ): Promise<void> {
    const item = this.page
      .getByTestId("balance-item")
      .filter({ hasText: title })
      .first();
    await expect(item).toBeVisible();
    const statusEl = item.getByTestId("balance-status");
    await expect(statusEl).toHaveText(status);
  }

  // --- Task Ordering in Do View ---

  async getDoListTaskOrder(): Promise<string[]> {
    await this.switchToDoView();
    const tasks = this.page.getByTestId("task-item");
    const count = await tasks.count();
    const titles: string[] = [];

    for (let i = 0; i < count; i++) {
      const task = tasks.nth(i);
      const titleText = await task.textContent();
      if (titleText) {
        titles.push(titleText.trim().split("\n")[0] || "");
      }
    }

    return titles;
  }

  async getTaskPosition(title: string): Promise<number> {
    const order = await this.getDoListTaskOrder();
    const position = order.findIndex((t) => t.includes(title));
    if (position === -1) {
      throw new Error(`Task "${title}" not found in Do list`);
    }
    return position;
  }

  async verifyTaskAppearsBeforeInDoList(
    firstTask: string,
    secondTask: string,
  ): Promise<void> {
    const order = await this.getDoListTaskOrder();
    const firstPos = order.findIndex((t) => t.includes(firstTask));
    const secondPos = order.findIndex((t) => t.includes(secondTask));

    if (firstPos === -1) {
      throw new Error(`Task "${firstTask}" not found in Do list`);
    }
    if (secondPos === -1) {
      throw new Error(`Task "${secondTask}" not found in Do list`);
    }

    expect(firstPos).toBeLessThan(secondPos);
  }

  // --- Score Trace in Do View ---

  /** Verifies a Do list task shows a score label. */
  async verifyDoTaskHasScore(title: string): Promise<void> {
    await this.switchToDoView();
    const row = this.page.getByTestId("task-item").filter({ hasText: title });
    await expect(row.first()).toBeVisible();
    const score = row.first().getByTestId("task-score");
    await expect(score).toBeVisible();
    await expect(score).toHaveText(/Score/);
  }

  /** Opens the score trace view for a task from the Do list. */
  async openScoreTrace(title: string): Promise<void> {
    await this.switchToDoView();
    const row = this.page.getByTestId("task-item").filter({ hasText: title });
    await expect(row.first()).toBeVisible();
    await row.first().getByTestId("task-score").click();
    await expect(this.page.getByTestId("score-trace")).toBeVisible();
  }

  /** Verifies the score trace breakdown is visible for a task. */
  async verifyScoreTraceBreakdown(title: string): Promise<void> {
    const trace = this.page.getByTestId("score-trace");
    await expect(trace).toBeVisible();
    await expect(trace.getByTestId("score-trace-task-title")).toHaveText(title);
    await expect(trace.getByTestId("score-trace-formula")).toBeVisible();
    await expect(trace.getByTestId("score-trace-feedback")).toBeVisible();
    await expect(trace.getByTestId("score-trace-importance")).toBeVisible();
    await expect(trace.getByTestId("score-trace-lead-time")).toBeVisible();
    await expect(trace.getByTestId("score-trace-visibility")).toBeVisible();
  }

  /** Verifies the lead time stage label in the score trace. */
  async verifyScoreTraceLeadTimeStage(stage: string): Promise<void> {
    const leadTime = this.page.getByTestId("score-trace-lead-time");
    await expect(leadTime).toBeVisible();
    await expect(leadTime).toHaveText(new RegExp(`Stage: ${stage}`));
  }
}
