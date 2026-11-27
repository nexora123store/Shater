import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const MODEL = "claude-sonnet-5-5", DAILY_LIMIT = 3, GLOBAL_LIMIT = 200;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...cors, "Content-Type": "application/json" } });
const PROMPT = (n: number) => `من المادة المرفقة (صور/PDF، حتى لو خط يد) اكتب ${n} سؤال تدريبي شامل لكل أجزائها، بنفس لغة المادة، موزعة بين: m اختيار من متعدد (4 اختيارات)، c أكمل (4 اختيارات)، t صح/خطأ (الاختيارات: ["صح","خطأ"])، e مقالي (سؤال أو اثنان فقط لو المحتوى يستحق).
أخرج JSON array فقط بلا أي نص آخر. كل عنصر: {"k":"m|c|t|e","q":"نص السؤال","o":["اختيارات"],"a":رقم الإجابة الصحيحة من 0,"e":"التفسير، وفي المقالي الإجابة النموذجية"}.
وزّع مكان الإجابة الصحيحة عشوائيًا. المقالي بدون o و a. اعتمد على المحتوى المرفق فقط.`;
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const uc = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await uc.auth.getUser();
    if (!user) return json({ error: "سجّل دخول الأول" });
    const body = await req.json();
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (!body.bank_id) { // بداية: إنشاء بنك فاضي بعد فحص الحد اليومي
      const since = new Date(); since.setUTCHours(0, 0, 0, 0);
      const { count: all } = await admin.from("banks").select("id", { count: "exact", head: true }).gte("created_at", since.toISOString());
      if ((all ?? 0) >= GLOBAL_LIMIT) return json({ error: "الخدمة وصلت للحد اليومي، جرّب بكرة." });
      const { count } = await admin.from("banks").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since.toISOString());
      if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `وصلت للحد اليومي (${DAILY_LIMIT} بنوك). كمّل بكرة.` });
      const { data, error } = await admin.from("banks").insert({ user_id: user.id, title: String(body.title ?? "مادة").slice(0, 80), questions: [] }).select("id").single();
      if (error) throw error;
      return json({ bank_id: data.id });
    }
    const { bank_id, paths, n } = body;
    const { data: bank } = await admin.from("banks").select("user_id,questions,calls").eq("id", bank_id).single();
    if (!bank || bank.user_id !== user.id) return json({ error: "بنك غير موجود" });
    if (bank.calls >= 25 || bank.questions.length >= 300) return json({ error: "وصلت للحد الأقصى لهذا البنك" });
    if (!Array.isArray(paths) || !paths.length || paths.length > 8 || paths.some((p: string) => !p.startsWith(user.id + "/"))) return json({ error: "ملفات غير صالحة" });
    const content: any[] = [];
    for (const p of paths) {
      const { data, error } = await admin.storage.from("uploads").download(p);
      if (error) throw error;
      const buf = new Uint8Array(await data.arrayBuffer());
      let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const ext = p.split(".").pop()!.toLowerCase(), b64 = btoa(bin);
      content.push(ext === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
        : { type: "image", source: { type: "base64", media_type: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg", data: b64 } });
    }
    content.push({ type: "text", text: PROMPT(Math.min(Math.max(+n || 20, 5), 40)) });
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: MODEL, max_tokens: 16000, messages: [{ role: "user", content }] }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error?.message || "AI error");
    const raw = JSON.parse(d.content.map((c: any) => c.text || "").join("").replace(/```json|```/g, "").trim());
    const qs = (Array.isArray(raw) ? raw : []).filter((x: any) => typeof x?.q === "string" && x.e && (x.k === "e" || (Array.isArray(x.o) && Number.isInteger(x.a) && x.o[x.a] !== undefined)));
    if (!qs.length) throw new Error("رد غير متوقع، جرّب تاني");
    const { error: ie } = await admin.from("banks").update({ questions: [...bank.questions, ...qs], calls: bank.calls + 1 }).eq("id", bank_id);
    if (ie) throw ie;
    await admin.storage.from("uploads").remove(paths); // الملفات الأصلية بتتمسح بعد التوليد
    return json({ ok: 1 });
  } catch (e) { return json({ error: String((e as Error).message || e) }); }
});
