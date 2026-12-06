import { GoalRecord, goalRecordSchema } from "./goal-model.js";
import { LoadedPage } from "./vault.js";
import { RecordEntry, readRecords } from "./structured-records.js";
export type GoalEntry = RecordEntry<GoalRecord>;
export const readGoalRecords = (page: LoadedPage) => readRecords(page, "goal", goalRecordSchema);
