import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, dateTime, message, money, type Event } from "./api";
import { Alert, Empty, ResourceState, useClock, useResource } from "./ui";
const icons = { concert: "♫", conference: "✳", sports: "↗", theatre: "◒" };
function EventCard({
  event,
  reload,
  onSuccess,
  now,
}: {
  event: Event;
  reload: () => void;
  onSuccess: (text: string) => void;
  now: number;
}) {
  const [tickets, setTickets] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const reason =
    new Date(event.startsAt).getTime() <= now
      ? "Event has started"
      : event.seatsAvailable === 0
        ? "Sold out"
        : "";
  async function book() {
    setBusy(true);
    setError("");
    try {
      await api("/events/" + event.id + "/book", {
        method: "POST",
        body: JSON.stringify({ tickets }),
      });
      onSuccess(
        tickets +
          " ticket" +
          (tickets === 1 ? "" : "s") +
          " booked for " +
          event.name +
          ".",
      );
      reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="event-card">
      <div className={"event-art art-" + event.category}>
        <span className="art-circle" />
        <span className="art-icon" aria-hidden="true">
          {icons[event.category]}
        </span>
        <span className="category">{event.category}</span>
        <span className="art-code">{event.code}</span>
      </div>
      <div className="card-body">
        <div className="event-meta">
          <span>
            {new Date(event.startsAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
            })}
          </span>
          <span className={event.seatsAvailable < 10 ? "scarce" : ""}>
            {event.seatsAvailable === 0
              ? "Fully booked"
              : event.seatsAvailable + " seats left"}
          </span>
        </div>
        <h3>{event.name}</h3>
        <p className="venue">{event.venue}</p>
        <p className="event-time">{dateTime(event.startsAt)}</p>
        <div className="booking-row">
          <div>
            <strong className="price">
              {event.ticketPrice === 0 ? "Free" : money(event.ticketPrice)}
            </strong>
            <span className="per-ticket"> / ticket</span>
          </div>
          <label className="quantity">
            Qty
            <input
              aria-label={"Ticket quantity for " + event.name}
              type="number"
              min={1}
              max={event.seatsAvailable}
              step={1}
              value={tickets}
              disabled={!!reason || busy}
              onChange={(e) => setTickets(Number(e.target.value))}
            />
          </label>
        </div>
        <button
          className="button primary wide"
          disabled={
            !!reason ||
            busy ||
            !Number.isInteger(tickets) ||
            tickets < 1 ||
            tickets > event.seatsAvailable
          }
          onClick={book}
        >
          {busy ? "Booking…" : reason || "Book tickets →"}
        </button>
        {error && <Alert>{error}</Alert>}
      </div>
    </article>
  );
}
export function Events() {
  const [query, setQuery] = useState(""),
    [success, setSuccess] = useState("");
  const { data, error, loading, reload } = useResource<Event[]>(
    "/events" + (query ? "/search?" + query : ""),
  );
  const now = useClock();
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget),
      params = new URLSearchParams();
    for (const [key, value] of values) {
      if (String(value).trim()) params.set(key, String(value).trim());
    }
    // A date-only upper bound includes the full selected day.
    if (params.has("dateTo"))
      params.set("dateTo", params.get("dateTo") + "T23:59:59.999Z");
    setQuery(params.toString());
    setSuccess("");
  }
  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">GO OUT. TUNE IN. SHOW UP.</p>
          <h1>
            Make a moment of it<span>.</span>
          </h1>
          <p className="muted">Discover live experiences that feel like you.</p>
        </div>
        <div className="heading-mark" aria-hidden="true">
          ↗
        </div>
      </section>
      <section className="discovery-banner">
        <div>
          <span className="banner-label">THE BEST PLANS START HERE</span>
          <h2>A seat for every kind of you.</h2>
          <p>From front-row energy to fresh perspectives. Find your thing.</p>
        </div>
        <div className="banner-ticket" aria-hidden="true">
          <span>ADMIT ONE</span>
          <strong>
            GO
            <br />
            LIVE.
          </strong>
          <span>✳ ✳ ✳</span>
        </div>
      </section>
      <form className="filters" onSubmit={search}>
        <div className="filter-top">
          <label className="grow">
            Find an experience
            <input name="name" placeholder="Search event names…" />
          </label>
          <label>
            Where
            <input name="venue" placeholder="Venue" />
          </label>
          <label>
            Category
            <select name="category" defaultValue="">
              <option value="">All experiences</option>
              {Object.keys(icons).map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <button className="button primary search-button">Search ↗</button>
        </div>
        <div className="filter-bottom">
          <label>
            From
            <input name="dateFrom" type="date" />
          </label>
          <label>
            Until
            <input name="dateTo" type="date" />
          </label>
          <label>
            Min price (₹)
            <input
              name="minPrice"
              type="number"
              min={0}
              step={1}
              placeholder="0"
            />
          </label>
          <label>
            Max price (₹)
            <input
              name="maxPrice"
              type="number"
              min={0}
              step={1}
              placeholder="Any"
            />
          </label>
          <button
            className="text-button reset"
            type="reset"
            onClick={() => {
              setQuery("");
              setSuccess("");
            }}
          >
            Clear filters
          </button>
        </div>
      </form>
      {success && (
        <div className="success" role="status">
          {success} <Link to="/bookings">View my bookings →</Link>
        </div>
      )}
      <div className="section-heading">
        <h2>{query ? "Your search results" : "Coming up next"}</h2>
        <span>
          {!loading && !error
            ? data?.length + " experiences"
            : "A little anticipation is a good thing"}
        </span>
      </div>
      <ResourceState loading={loading} error={error} retry={reload} />
      {!loading &&
        !error &&
        (data?.length ? (
          <div className="event-grid">
            {data.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                reload={reload}
                onSuccess={setSuccess}
                now={now}
              />
            ))}
          </div>
        ) : (
          <Empty title="Nothing on the calendar yet.">
            Try a different search or check back for new experiences.
          </Empty>
        ))}
    </>
  );
}
