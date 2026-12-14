export type FormState = {
  error?: string;
  success?: string;
} | null;

export type ActionResult = {
  ok: boolean;
  message: string;
};
