import { useState } from "react";
import { Link } from "react-router-dom";
import { api, dateTime, message, money, type Booking } from "./api";
import { Alert, Empty, ResourceState, useClock, useResource } from "./ui";
export function Bookings() {
  const { data, error, loading, reload } =
    useResource<Booking[]>("/bookings/me");
  const [busy, setBusy] = useState(""),
    [actionError, setActionError] = useState(""),
    [notice, setNotice] = useState("");
  const now = useClock();
  async function cancel(booking: Booking) {
    if (
      !window.confirm(
        "Cancel " +
          booking.tickets +
          " ticket(s) for " +
          booking.event.name +
          "? Your seats will be released.",
      )
    )
      return;
    setBusy(booking.id);
    setActionError("");
    setNotice("");
    try {
      await api("/bookings/" + booking.id + "/cancel", { method: "POST" });
      setNotice("Booking cancelled. Your seats have been released.");
      reload();
    } catch (e) {
      setActionError(message(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">A LITTLE SOMETHING TO LOOK FORWARD TO</p>
          <h1>
            Your plans, all here<span>.</span>
          </h1>
          <p className="muted">
            Keep track of the moments you’ve made room for.
          </p>
        </div>
        <Link className="button outline" to="/events">
          Explore events ↗
        </Link>
      </section>
      {actionError && <Alert>{actionError}</Alert>}
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <ResourceState loading={loading} error={error} retry={reload} />
      {!loading &&
        !error &&
        (data?.length ? (
          <div className="bookings-list">
            {data.map((b) => {
              const started = new Date(b.event.startsAt).getTime() <= now;
              return (
                <article className="booking-card" key={b.id}>
                  <div className={"booking-date art-" + b.event.category}>
                    <strong>{new Date(b.event.startsAt).getDate()}</strong>
                    <span>
                      {new Date(b.event.startsAt).toLocaleDateString("en-IN", {
                        month: "short",
                      })}
                    </span>
                  </div>
                  <div className="booking-info">
                    <span className="eyebrow">{b.event.category}</span>
                    <h2>{b.event.name}</h2>
                    <p>
                      {b.event.venue} · {dateTime(b.event.startsAt)}
                    </p>
                    <p className="booking-reference">
                      Booked {dateTime(b.bookedAt)} · Ref{" "}
                      {b.id.slice(-8).toUpperCase()}
                    </p>
                  </div>
                  <div className="booking-detail">
                    <span className={"status " + b.status}>{b.status}</span>
                    <strong>{money(b.totalPrice)}</strong>
                    <span>
                      {b.tickets} ticket{b.tickets === 1 ? "" : "s"}
                    </span>
                    {b.status === "confirmed" && !started ? (
                      <button
                        className="text-button danger"
                        disabled={!!busy}
                        onClick={() => cancel(b)}
                      >
                        {busy === b.id ? "Cancelling…" : "Cancel booking"}
                      </button>
                    ) : (
                      <small>
                        {started ? "Event has started" : "Seats released"}
                      </small>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty title="Your next story is waiting.">
            You haven’t booked anything yet.{" "}
            <Link to="/events">Find your first experience →</Link>
          </Empty>
        ))}
    </>
  );
}
