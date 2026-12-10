import bcrypt from "bcrypt";
import { db } from "../src/db.js";

export async function seed() {
  for (const account of [
    {
      name: "Demo Admin",
      email: "admin@demo.local",
      password: "Admin@123",
      role: "admin",
    },
    {
      name: "Demo User",
      email: "user@demo.local",
      password: "User@123",
      role: "user",
    },
  ]) {
    const { password, ...data } = account;
    await db.user.upsert({
      where: { email: data.email },
      update: {},
      create: { ...data, passwordHash: await bcrypt.hash(password, 10) },
    });
  }
  const examples = [
    [
      "CITY-JAZZ",
      "Jazz under the stars",
      "Riverside Amphitheatre",
      "concert",
      3,
      850,
      80,
    ],
    [
      "BUILD-26",
      "Build / Developer Conference",
      "Innovation Centre",
      "conference",
      7,
      1500,
      120,
    ],
    ["CITY-DERBY", "The City Derby", "Central Stadium", "sports", 12, 600, 200],
    [
      "NIGHT-STAGE",
      "A Night on Stage",
      "Grand Theatre",
      "theatre",
      18,
      450,
      60,
    ],
    [
      "ACOUSTIC",
      "Acoustic Sessions",
      "The Listening Room",
      "concert",
      24,
      700,
      0,
    ],
    [
      "DESIGN-DAY",
      "Design for Everyone",
      "Community Hub",
      "conference",
      30,
      0,
      50,
    ],
  ] as const;
  const now = Date.now();
  for (const [
    code,
    name,
    venue,
    category,
    days,
    ticketPrice,
    seatsAvailable,
  ] of examples) {
    // Preserve inventory, bookings and dates on repeat runs.
    await db.event.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name,
        venue,
        category,
        startsAt: new Date(now + days * 86400000),
        ticketPrice,
        seatsAvailable,
      },
    });
  }
}
