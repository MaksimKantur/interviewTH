import { withSession } from "@/lib/auth";
import { pollDeviceFlow } from "@/lib/github-auth";

export const POST = withSession(async () => Response.json(await pollDeviceFlow()));
