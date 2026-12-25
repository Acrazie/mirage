import { afterAll } from "bun:test";

const nonce = process.env.MIRAGE_BUN_INSPECTOR_NONCE;

afterAll(async () => {
  if (!nonce) throw new Error("Missing Bun inspector completion nonce");
  console.log(`Mirage Bun tests complete: ${nonce}`);
  if (await Bun.stdin.text() !== nonce) throw new Error("Bun inspector completion was not acknowledged");
});
