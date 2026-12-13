export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    const { texts } = await request.json();
    const res = await env.AI.run('@cf/baai/bge-small-en-v1.5', { text: texts });
    return Response.json(res);
  },
};
