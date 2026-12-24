import { describe, expect, it } from "vitest";
import { describeIssue } from "./validate.middleware";

describe("describeIssue", () => {
  it.each([
    ["lineItems.0.description", "Description is required", "Line item 1: Description is required"],
    ["template.lineItems.2.quantity", "Quantity must be positive", "Line item 3: Quantity must be positive"],
    ["dueDate", "Invalid input: expected string, received undefined", "Due date is missing or not valid"],
    ["to.email", "Enter a valid email address", "To email: Enter a valid email address"],
    ["", "End date can't be before the start date", "End date can't be before the start date"],
  ])("%s", (field, message, expected) => expect(describeIssue({ field, message })).toBe(expected));
});
