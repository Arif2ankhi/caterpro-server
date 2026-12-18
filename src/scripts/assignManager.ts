import "dotenv/config";
import { ObjectId } from "mongodb";
import { closeDB, connectDB, getDB } from "../infrastructure/db.js";

const MISSING_MANAGER_FILTER = {
  $or: [
    { managerId: { $exists: false } },
    { managerId: null },
    { managerId: "" },
  ],
};

interface LookupUser {
  _id: ObjectId;
  name?: string;
  email?: string;
  role?: string;
}

interface LookupBooking {
  _id: ObjectId;
  packageId?: ObjectId | string;
}

async function main(): Promise<void> {
  await connectDB();
  const db = getDB();
  const users = db.collection<LookupUser>("user");
  const packages = db.collection("packages");
  const bookings = db.collection<LookupBooking>("bookings");

  const emailArg = process.argv[2]?.trim().toLowerCase();
  let manager: LookupUser | null;

  if (emailArg) {
    manager = await users.findOne({
      email: emailArg,
      role: { $regex: /^manager$/i },
    });
    if (!manager) {
      console.error(
        `No MANAGER user found with email "${emailArg}". Pass a manager email or omit the argument to use the first MANAGER.`
      );
      process.exitCode = 1;
      return;
    }
  } else {
    manager = await users.findOne(
      { role: { $regex: /^manager$/i } },
      { sort: { createdAt: 1 } }
    );
    if (!manager) {
      console.error("No MANAGER user found. Promote a user to MANAGER first.");
      process.exitCode = 1;
      return;
    }
  }

  const defaultManagerId = manager._id.toString();
  const now = new Date();

  const packageResult = await packages.updateMany(MISSING_MANAGER_FILTER, {
    $set: { managerId: defaultManagerId, updatedAt: now },
  });

  const missingBookings = await bookings
    .find(MISSING_MANAGER_FILTER, { projection: { _id: 1, packageId: 1 } })
    .toArray();

  let bookingsUpdated = 0;
  let bookingsFromPackage = 0;
  let bookingsFromDefault = 0;

  for (const booking of missingBookings) {
    let resolvedManagerId = defaultManagerId;
    let resolvedFromPackage = false;

    if (booking.packageId) {
      const packageId = String(booking.packageId);
      if (ObjectId.isValid(packageId)) {
        const pkg = await packages.findOne(
          { _id: new ObjectId(packageId) },
          { projection: { managerId: 1 } }
        );
        const packageManagerId =
          pkg && typeof pkg.managerId === "string" ? pkg.managerId.trim() : "";
        if (packageManagerId) {
          resolvedManagerId = packageManagerId;
          resolvedFromPackage = true;
        }
      }
    }

    await bookings.updateOne(
      { _id: booking._id },
      { $set: { managerId: resolvedManagerId, updatedAt: now } }
    );
    bookingsUpdated += 1;
    if (resolvedFromPackage) bookingsFromPackage += 1;
    else bookingsFromDefault += 1;
  }

  console.log(
    `Default manager: ${manager.name ?? "(no name)"} <${manager.email ?? "no email"}> (${defaultManagerId})`
  );
  console.log(`Packages missing manager updated: ${packageResult.modifiedCount}`);
  console.log(`Bookings missing manager updated: ${bookingsUpdated}`);
  console.log(`  - from package manager: ${bookingsFromPackage}`);
  console.log(`  - from default manager: ${bookingsFromDefault}`);
}

main()
  .catch((error) => {
    console.error("Backfill failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
