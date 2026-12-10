import { useState, type FormEvent } from "react";
import { api, dateTime, message, money, type Event } from "./api";
import { Alert, Empty, ResourceState, useResource } from "./ui";
function localDate(value: string) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function Admin() {
  const { data, error, loading, reload } = useResource<Event[]>("/events");
  const [editing, setEditing] = useState<Event | null>(null),
    [formKey, setFormKey] = useState(0),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(""),
    [notice, setNotice] = useState("");
  function clear() {
    setEditing(null);
    setFormKey((k) => k + 1);
    setFormError("");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    setNotice("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const body = {
      ...values,
      startsAt: new Date(String(values.startsAt)).toISOString(),
      ticketPrice: Number(values.ticketPrice),
      seatsAvailable: Number(values.seatsAvailable),
    };
    try {
      await api("/events" + (editing ? "/" + editing.id : ""), {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      setNotice(editing ? "Event updated." : "Event created.");
      clear();
      reload();
    } catch (e) {
      setFormError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">BEHIND THE GOOD TIMES</p>
          <h1>
            Set the stage<span>.</span>
          </h1>
          <p className="muted">
            Create experiences. Manage the details. Bring people together.
          </p>
        </div>
        <span className="admin-badge">ADMIN WORKSPACE</span>
      </section>
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <section className="admin-form-panel">
        <div className="section-heading">
          <h2>{editing ? "Edit experience" : "Create an experience"}</h2>
          {editing && (
            <button type="button" className="text-button" onClick={clear}>
              Cancel edit
            </button>
          )}
        </div>
        <form
          key={(editing?.id || "new") + formKey}
          onSubmit={save}
          className="admin-form"
        >
          <label>
            Event code
            <input
              name="code"
              required
              maxLength={30}
              defaultValue={editing?.code}
              placeholder="CITY-JAZZ"
            />
          </label>
          <label className="span-two">
            Event name
            <input
              name="name"
              required
              maxLength={150}
              defaultValue={editing?.name}
              placeholder="Something worth showing up for"
            />
          </label>
          <label>
            Venue
            <input
              name="venue"
              required
              maxLength={200}
              defaultValue={editing?.venue}
              placeholder="Where it happens"
            />
          </label>
          <label>
            Category
            <select
              name="category"
              defaultValue={editing?.category || "concert"}
            >
              {["concert", "conference", "sports", "theatre"].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Starts at (your local time)
            <input
              type="datetime-local"
              name="startsAt"
              required
              min={localDate(new Date().toISOString())}
              defaultValue={editing ? localDate(editing.startsAt) : undefined}
            />
          </label>
          <label>
            Ticket price (₹)
            <input
              type="number"
              name="ticketPrice"
              min={0}
              max={2147483647}
              step={1}
              required
              defaultValue={editing?.ticketPrice ?? 0}
            />
          </label>
          <label>
            Available seats
            <input
              type="number"
              name="seatsAvailable"
              min={0}
              max={2147483647}
              step={1}
              required
              defaultValue={editing?.seatsAvailable ?? 50}
            />
          </label>
          <div className="form-action">
            <button className="button primary" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save changes →" : "Create event →"}
            </button>
          </div>
          {formError && (
            <div className="full-row">
              <Alert>{formError}</Alert>
            </div>
          )}
        </form>
      </section>
      <div className="section-heading">
        <h2>Upcoming experiences</h2>
        <span>Manage your live calendar</span>
      </div>
      <ResourceState loading={loading} error={error} retry={reload} />
      {!loading &&
        !error &&
        (data?.length ? (
          <div className="admin-list">
            {data.map((event) => (
              <AdminRow
                key={event.id}
                event={event}
                reload={reload}
                onEdit={() => {
                  setEditing(event);
                  setFormError("");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ))}
          </div>
        ) : (
          <Empty title="The stage is yours.">
            Create your first experience using the form above.
          </Empty>
        ))}
    </>
  );
}
function AdminRow({
  event,
  reload,
  onEdit,
}: {
  event: Event;
  reload: () => void;
  onEdit: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function remove() {
    if (
      !window.confirm(
        "Delete " + event.name + "? Events with bookings cannot be deleted.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api("/events/" + event.id, { method: "DELETE" });
      reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function addSeats(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = e.currentTarget,
      seats = Number(new FormData(form).get("seats"));
    try {
      await api("/events/" + event.id + "/add-seats", {
        method: "POST",
        body: JSON.stringify({ seats }),
      });
      form.reset();
      reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="admin-row">
      <div className="admin-event-info">
        <span className="eyebrow">
          {event.code} · {event.category}
        </span>
        <h3>{event.name}</h3>
        <p>
          {event.venue} · {dateTime(event.startsAt)}
        </p>
        <span className="muted">
          {money(event.ticketPrice)} · {event.seatsAvailable} seats available
        </span>
      </div>
      <div className="admin-actions">
        <form onSubmit={addSeats} className="add-seats">
          <input
            aria-label={"Seats to add for " + event.name}
            name="seats"
            type="number"
            placeholder="Seats"
            required
            min={1}
            max={2147483647}
            step={1}
            disabled={busy}
          />
          <button className="button outline" disabled={busy}>
            Add seats
          </button>
        </form>
        <button className="text-button" onClick={onEdit} disabled={busy}>
          Edit
        </button>
        <button className="text-button danger" onClick={remove} disabled={busy}>
          Delete
        </button>
      </div>
      {error && (
        <div className="full-row">
          <Alert>{error}</Alert>
        </div>
      )}
    </article>
  );
}
