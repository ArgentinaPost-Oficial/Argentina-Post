import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { chromium } from "playwright-core";

const files = unzipSync(await readFile("public/descargas/lector-pages.zip"));
const origin = "http://127.0.0.1:3003";
const profile = {
  id: "9c5593c3-cb67-4cca-9d6b-410becaa574d",
  name: "Admin",
  bio: "Anuncios del diario",
  avatar: "Sol",
  is_admin: true,
};
const story = {
  id: "1a027efc-21ec-49de-a00e-6fceae4e4979",
  author_id: profile.id,
  author_name: profile.name,
  is_admin: true,
  title: "Nueva edición",
  summary: "Novedades",
  category: "historia",
  topic: "Memoria",
  published_at: "2026-12-07T12:00:00Z",
  body: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Ya está disponible." }],
      },
    ],
  },
  likes: 0,
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  for (const width of [390, 1366]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    const page = await ctx.newPage();
    let token;
    const comments=[];
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin === origin) {
        const name = url.pathname.slice(1);
        const asset = files[name] ? name : "index.html";
        if (asset === "index.html" && name)
          assert(
            strFromU8(files._redirects).includes(
              "/" + name.split("/")[0] + "/* / 200",
            ),
          );
        return route.fulfill({
          body: Buffer.from(files[asset]),
          contentType: {
            "index.html": "text/html",
            "lector.js": "text/javascript",
            "lector.css": "text/css",
            "icon.svg": "image/svg+xml",
          }[asset],
        });
      }
      if(url.hostname.startsWith("argentina-post-comentarios.")){
        if(req.method()==="POST"){const data=req.postDataJSON();comments.unshift({seq:1,name:data.name||"Lector",body:data.body});return route.fulfill({json:{ok:true}})}
        return route.fulfill({json:{items:comments,more:false}});
      }
      if (url.pathname.endsWith("/post_profiles")) {
        assert.equal(url.searchParams.get("id"), "eq." + profile.id);
        return route.fulfill({ json: [profile] });
      }
      if (url.pathname.endsWith("/post_reader")) {
        if (url.searchParams.has("author_id"))
          assert.equal(url.searchParams.get("author_id"), "eq." + profile.id);
        if(url.searchParams.get("select")?.startsWith("id,src:"))return route.fulfill({json:[]});
        if(!url.searchParams.has("id")&&!url.searchParams.has("author_id")){
          const current=new URL(req.headers().referer||origin);
          if(current.searchParams.has("seccion"))assert.equal(url.searchParams.get("category"),"eq.historia");
          assert.equal(url.searchParams.get("order"),url.searchParams.get("limit")==="4"?"likes.desc,published_at.desc,id.desc":"published_at.desc,id.desc");
        }
        const onProfile = url.searchParams.has("author_id");
        return route.fulfill({ json: onProfile ? [story, {
          ...story, id: "0f693262-8236-4e36-9fc7-73c053a1d6fd", title: "Historias de la ciudad",
          summary: "Una mirada a las personas y lugares que hacen a la memoria del barrio.",
        }] : [story] });
      }
      assert(url.pathname.endsWith("/rpc/post_set_like"));
      const vote = req.postDataJSON();
      assert.equal(vote.article_id, story.id);
      assert.match(vote.visitor_key, /^[0-9a-f]{64}$/);
      if (token) assert.equal(vote.visitor_key, token);
      else token = vote.visitor_key;
      story.likes = Number(vote.liked);
      return route.fulfill({ json: story.likes });
    });
    await page.goto(origin);
    for(const path of ["/", "/?seccion=historia"]) {
      await page.goto(origin+path);
      const ranked=page.getByRole("region",{name:/^Más Me gusta/});
      const recent=page.getByRole("region",{name:/^Últimas publicaciones/});
      await recent.getByRole("button",{name:/Me gusta/}).click();
      await ranked.getByRole("button",{pressed:true,name:/1/}).click();
      await recent.getByRole("button",{pressed:false,name:/0/}).waitFor();
    }
    await page.getByRole("region",{name:/^Más Me gusta/}).getByRole("link",{name:"Admin",exact:true}).click();
    await page.getByRole("heading", { name: "Admin", exact: true }).waitFor();
    await page.getByText("Anuncios del diario").waitFor();
    const listing = page.getByRole("region", {name: "Publicaciones"});
    assert.equal(await listing.getByRole("article").count(), 2);
    const [first, second] = await listing.getByRole("article").all();
    const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
    assert(width < 600 ? b.y >= a.y + a.height : b.x >= a.x + a.width);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.EDITOR_SCREENSHOTS)
      await page.screenshot({path: process.env.EDITOR_SCREENSHOTS + "/perfil-publico-" + width + ".png"});
    await page.getByRole("link", { name: story.title }).click();
    await page.locator(".mesa-layout aside .official-badge").waitFor();
    await page.getByLabel("Tu comentario").fill("Una lectura interesante.");
    await page.getByRole("button",{name:"Publicar comentario"}).click();
    await page.getByText("Una lectura interesante.",{exact:true}).waitFor();
    await page.getByRole("button",{name:/Compartir publicación/}).waitFor();
    const like = page.getByRole("button", { name: /Me gusta/ });
    await like.click();
    await page.getByRole("button", { pressed: true, name: /1/ }).waitFor();
    await page.reload();
    await page.getByRole("button", { pressed: true, name: /1/ }).click();
    await page.getByRole("button", { pressed: false, name: /0/ }).waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await ctx.close();
  }
  console.log(
    "OK: perfil público, nota, firma oficial y voto anónimo persistente en móvil y escritorio",
  );
} finally {
  await browser.close();
}
