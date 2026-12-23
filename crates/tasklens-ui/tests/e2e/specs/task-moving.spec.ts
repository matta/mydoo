import { test } from "../fixtures";

test.describe("Task Moving", () => {
  test.beforeEach(async ({ I }) => {
    await I.Given.seededWithSampleData();
  });

  test("Move Task to Another Parent", async ({ I }) => {
    await I.Given.taskExists("Move Root");
    await I.Given.taskExists("Move Target");
    await I.Given.taskAsChildOf("Move Child", "Move Root");

    await I.When.movesTaskTo("Move Child", "Move Target");
    await I.When.switchToPlanView();
    await I.When.expandsTask("Move Target");
    await I.Then.taskIsVisible("Move Child");
  });

  test("Pressing outside the Move dialog only closes the dialog", async ({
    I,
  }) => {
    await I.Given.taskExists("Keep Me");

    await I.When.opensMovePickerFor("Keep Me");
    await I.When.pressesOutsideMovePickerOverDelete();
    await I.Then.movePickerIsClosedAndEditorIsOpen();
    await I.Then.taskIsVisible("Keep Me");
  });

  test("Escape closes the Move dialog", async ({ I }) => {
    await I.Given.taskExists("Keep Me");

    await I.When.opensMovePickerFor("Keep Me");
    await I.When.pressesEscape();
    await I.Then.movePickerIsClosedAndEditorIsOpen();

    // Pressing plain text must not move focus out of reach of Escape.
    await I.When.reopensMovePicker();
    await I.When.pressesMovePickerTitle();
    await I.When.pressesEscape();
    await I.Then.movePickerIsClosedAndEditorIsOpen();
  });

  test("Prevents Moving Task to Own Descendant (Cycle Detection)", async ({
    I,
  }) => {
    await I.Given.taskExists("Cycle Parent");
    await I.Given.taskAsChildOf("Cycle Child", "Cycle Parent");
    await I.Given.taskAsChildOf("Cycle Grandchild", "Cycle Child");

    await I.When.opensMovePickerFor("Cycle Parent");
    await I.Then.shouldSeeDisabledOrHiddenInMovePicker("Cycle Child");
    await I.Then.shouldSeeDisabledOrHiddenInMovePicker("Cycle Grandchild");
  });
});
