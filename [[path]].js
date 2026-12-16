export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const json = (data, status=200) => new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
  if (!env.DB) return json({error:"D1 데이터베이스 바인딩이 설정되지 않았습니다."},500);
  if (request.method === "GET" && parts.length === 2 && parts[1] === "posts") {
    const { results } = await env.DB.prepare(
      `SELECT p.id,p.author,p.title,p.body,p.created_at,
       COALESCE((SELECT json_group_array(json_object('id',r.id,'author',r.author,'body',r.body,'created_at',r.created_at))
       FROM replies r WHERE r.post_id=p.id ORDER BY r.id), '[]') AS replies
       FROM posts p ORDER BY p.id DESC LIMIT 100`
    ).all();
    return json(results.map(p => ({...p, replies: typeof p.replies === "string" ? JSON.parse(p.replies) : p.replies})));
  }
  if (request.method === "POST" && parts.length === 2 && parts[1] === "posts") {
    const data = await request.json().catch(()=>null);
    if (!data || !valid(data.author,24) || !valid(data.title,80) || !valid(data.body,3000))
      return json({error:"작성자, 제목, 내용을 확인해 주세요."},400);
    const result = await env.DB.prepare(
      "INSERT INTO posts(author,title,body) VALUES(?,?,?)"
    ).bind(data.author.trim(),data.title.trim(),data.body.trim()).run();
    const row = await env.DB.prepare("SELECT id,author,title,body,created_at FROM posts WHERE id=?").bind(result.meta.last_row_id).first();
    return json({...row,replies:[]},201);
  }
  if (request.method === "POST" && parts.length === 4 && parts[1] === "posts" && parts[3] === "replies") {
    const postId = Number(parts[2]); const data = await request.json().catch(()=>null);
    if (!Number.isSafeInteger(postId) || !data || !valid(data.author,24) || !valid(data.body,1000))
      return json({error:"답변 내용을 확인해 주세요."},400);
    const exists = await env.DB.prepare("SELECT id FROM posts WHERE id=?").bind(postId).first();
    if (!exists) return json({error:"게시글을 찾을 수 없습니다."},404);
    const result = await env.DB.prepare("INSERT INTO replies(post_id,author,body) VALUES(?,?,?)")
      .bind(postId,data.author.trim(),data.body.trim()).run();
    const row = await env.DB.prepare("SELECT id,author,body,created_at FROM replies WHERE id=?").bind(result.meta.last_row_id).first();
    return json(row,201);
  }
  return json({error:"Not found"},404);
}
function valid(value,max) { return typeof value==="string" && value.trim().length>0 && value.length<=max; }
