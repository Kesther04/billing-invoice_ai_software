// server/src/shared/validators/client.validator.ts
import { z } from "zod";
import { optionalEmail, text } from "./common.validator";

const fields = {
  name:    text(200).min(1, "Name is required"),
  email:   optionalEmail.nullish(),
  phone:   text(50).nullish(),
  company: text(200).nullish(),
  address: text(500).nullish(),
};

export const createClientSchema = z.object(fields);
export const updateClientSchema = z.object(fields).partial();
