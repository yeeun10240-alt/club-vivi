// CLUB VIVI 게시판 API (Cloudflare Pages Functions + D1)
// GET    /api/posts                         목록
// POST   /api/posts                         글 작성   {author,title,body,password}
// PUT    /api/posts/:id                     글 수정   {title,body,password}
// DELETE /api/posts/:id                     글 삭제   {password}
// POST   /api/posts/:id/replies             답변 작성 {author,body,password}
// PUT    /api/posts/:id/replies/:rid        답변 수정 {body,password}
// DELETE /api/posts/:id/replies/:rid        답변 삭제 {password}
// 환경변수 ADMIN_PASSWORD(선택)를 설정하면 그 비밀번호로 모든 글/답변을 수정·삭제할 수 있습니다.

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean); // ["api","posts",id,"replies",rid]
  const method = request.method;
  const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
  if (!env.DB) return json({ error: "D1 데이터베이스 바인딩이 설정되지 않았습니다." }, 500);
  if (parts[0] !== "api" || parts[1] !== "posts") return json({ error: "Not found" }, 404);

  const body = ["POST", "PUT", "DELETE"].includes(method) ? await request.json().catch(() => null) : null;
  const postId = parts[2] !== undefined ? toId(parts[2]) : null;
  const isReplyPath = parts[3] === "replies";
  const replyId = parts[4] !== undefined ? toId(parts[4]) : null;

  // ---------- 목록 ----------
  if (method === "GET" && parts.length === 2) {
    const { results } = await env.DB.prepare(
      `SELECT p.id,p.author,p.title,p.body,p.created_at,p.updated_at,
       COALESCE((SELECT json_group_array(json_object('id',r.id,'author',r.author,'body',r.body,'created_at',r.created_at,'updated_at',r.updated_at))
       FROM (SELECT * FROM replies WHERE post_id=p.id ORDER BY id) r), '[]') AS replies
       FROM posts p ORDER BY p.id DESC LIMIT 100`
    ).all();
    return json(results.map(p => ({ ...p, replies: typeof p.replies === "string" ? JSON.parse(p.replies) : p.replies })));
  }

  // ---------- 글 작성 ----------
  if (method === "POST" && parts.length === 2) {
    if (!body || !valid(body.author, 24) || !valid(body.title, 80) || !valid(body.body, 3000))
      return json({ error: "작성자, 제목, 내용을 확인해 주세요." }, 400);
    if (!validPw(body.password)) return json({ error: "비밀번호는 4~30자로 입력해 주세요." }, 400);
    const pw = await hashPw(body.password);
    const result = await env.DB.prepare("INSERT INTO posts(author,title,body,pw_hash) VALUES(?,?,?,?)")
      .bind(body.author.trim(), body.title.trim(), body.body.trim(), pw).run();
    const row = await env.DB.prepare("SELECT id,author,title,body,created_at,updated_at FROM posts WHERE id=?")
      .bind(result.meta.last_row_id).first();
    return json({ ...row, replies: [] }, 201);
  }

  // ---------- 글 수정 / 삭제 ----------
  if ((method === "PUT" || method === "DELETE") && parts.length === 3) {
    if (postId === null) return json({ error: "잘못된 요청입니다." }, 400);
    const post = await env.DB.prepare("SELECT id,pw_hash FROM posts WHERE id=?").bind(postId).first();
    if (!post) return json({ error: "게시글을 찾을 수 없습니다." }, 404);
    if (!body || !(await authorized(env, post, body.password)))
      return json({ error: "비밀번호가 일치하지 않습니다." }, 403);
    if (method === "DELETE") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM replies WHERE post_id=?").bind(postId),
        env.DB.prepare("DELETE FROM posts WHERE id=?").bind(postId)
      ]);
      return json({ ok: true });
    }
    if (!valid(body.title, 80) || !valid(body.body, 3000)) return json({ error: "제목과 내용을 확인해 주세요." }, 400);
    await env.DB.prepare("UPDATE posts SET title=?,body=?,updated_at=datetime('now') WHERE id=?")
      .bind(body.title.trim(), body.body.trim(), postId).run();
    const row = await env.DB.prepare("SELECT id,author,title,body,created_at,updated_at FROM posts WHERE id=?").bind(postId).first();
    return json(row);
  }

  // ---------- 답변 작성 ----------
  if (method === "POST" && isReplyPath && parts.length === 4) {
    if (postId === null || !body || !valid(body.author, 24) || !valid(body.body, 1000))
      return json({ error: "답변 내용을 확인해 주세요." }, 400);
    if (!validPw(body.password)) return json({ error: "비밀번호는 4~30자로 입력해 주세요." }, 400);
    const exists = await env.DB.prepare("SELECT id FROM posts WHERE id=?").bind(postId).first();
    if (!exists) return json({ error: "게시글을 찾을 수 없습니다." }, 404);
    const pw = await hashPw(body.password);
    const result = await env.DB.prepare("INSERT INTO replies(post_id,author,body,pw_hash) VALUES(?,?,?,?)")
      .bind(postId, body.author.trim(), body.body.trim(), pw).run();
    const row = await env.DB.prepare("SELECT id,author,body,created_at,updated_at FROM replies WHERE id=?")
      .bind(result.meta.last_row_id).first();
    return json(row, 201);
  }

  // ---------- 답변 수정 / 삭제 ----------
  if ((method === "PUT" || method === "DELETE") && isReplyPath && parts.length === 5) {
    if (postId === null || replyId === null) return json({ error: "잘못된 요청입니다." }, 400);
    const reply = await env.DB.prepare("SELECT id,pw_hash FROM replies WHERE id=? AND post_id=?").bind(replyId, postId).first();
    if (!reply) return json({ error: "답변을 찾을 수 없습니다." }, 404);
    if (!body || !(await authorized(env, reply, body.password)))
      return json({ error: "비밀번호가 일치하지 않습니다." }, 403);
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM replies WHERE id=?").bind(replyId).run();
      return json({ ok: true });
    }
    if (!valid(body.body, 1000)) return json({ error: "답변 내용을 확인해 주세요." }, 400);
    await env.DB.prepare("UPDATE replies SET body=?,updated_at=datetime('now') WHERE id=?").bind(body.body.trim(), replyId).run();
    const row = await env.DB.prepare("SELECT id,author,body,created_at,updated_at FROM replies WHERE id=?").bind(replyId).first();
    return json(row);
  }

  return json({ error: "Not found" }, 404);
}

function valid(value, max) { return typeof value === "string" && value.trim().length > 0 && value.length <= max; }
function validPw(v) { return typeof v === "string" && v.length >= 4 && v.length <= 30; }
function toId(s) { const n = Number(s); return Number.isSafeInteger(n) && n > 0 ? n : null; }

// ---------- 비밀번호 (PBKDF2-SHA256, 솔트 포함 저장) ----------
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16)));
async function derive(password, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
}
async function hashPw(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return toHex(salt) + ":" + toHex(await derive(password, salt));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function authorized(env, row, password) {
  if (typeof password !== "string" || !password || password.length > 100) return false;
  if (env.ADMIN_PASSWORD && safeEqual(password, String(env.ADMIN_PASSWORD))) return true;
  if (!row.pw_hash || !row.pw_hash.includes(":")) return false; // 비밀번호 없는 예전 글은 관리자만 가능
  const [saltHex, hashHex] = row.pw_hash.split(":");
  return safeEqual(toHex(await derive(password, fromHex(saltHex))), hashHex);
}
