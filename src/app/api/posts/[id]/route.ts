import { jsonError } from "@/lib/http";
import { removeScheduledPost, reschedulePost, updateScheduledPost } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    // Calendar drag: { reschedule: true, scheduledAt } moves the time only and never publishes.
    if (body && body.reschedule === true) {
      return Response.json(await reschedulePost(id, body.scheduledAt));
    }
    return Response.json(await updateScheduledPost(id, body));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    await removeScheduledPost(id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
