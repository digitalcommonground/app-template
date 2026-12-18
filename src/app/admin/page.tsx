import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { SESSION_COOKIE, userForSession } from "@/lib/server/auth";
import { ADMIN_DOCS } from "@/lib/server/adminDocs";
import { listAudit } from "@/lib/server/audit";

// Server component: role is checked on the server and non-admins get a
// 404. Admin docs are imported only here (and the admin API), never by
// client components, so they stay out of the non-admin client bundle.
export default async function AdminPage() {
  const cookie = (await headers()).get("cookie") ?? "";
  const token = cookie.split(";").map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  const user = userForSession(token ? decodeURIComponent(token) : undefined);
  if (!user || user.role !== "admin") notFound();
  return (
    <>
      <h1>Admin</h1>
      {ADMIN_DOCS.map((d) => (
        <section className="card" key={d.slug}>
          <h2>{d.title}</h2>
          <p>{d.body}</p>
        </section>
      ))}
      <section className="card">
        <h2>Recent audit log</h2>
        <ul>
          {listAudit(20).map((a) => (
            <li key={a.id}>{new Date(a.at).toISOString()} · {a.action} · {a.detail}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
