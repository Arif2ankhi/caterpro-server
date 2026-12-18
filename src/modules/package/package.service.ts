import { ObjectId, type Collection, type Filter, type Sort } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import { normalizeRoleValue } from "../profile/profile.service.js";
import type {
  CreatePackageInput,
  ListPackagesQuery,
  ManagerInfo,
  PackageDetailResponse,
  PackageDocument,
  PackageResponse,
  UpdatePackageInput,
} from "./package.model.js";

function packages(): Collection<PackageDocument> {
  return getDB().collection<PackageDocument>("packages");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function serializePackage(doc: PackageDocument): PackageResponse {
  return {
    _id: doc._id.toString(),
    ...(doc.managerId ? { managerId: doc.managerId } : {}),
    image: doc.image,
    name: doc.name,
    description: doc.description,
    category: doc.category,
    pricePerPerson: doc.pricePerPerson,
    minGuests: doc.minGuests,
    isMostRequested: doc.isMostRequested ?? false,
    isAvailable: doc.isAvailable ?? true,
    isDeleted: doc.isDeleted ?? false,
    menuItems: (doc.menuItems ?? []).map((item) => ({
      name: item.name,
      ...(item.description !== undefined ? { description: item.description } : {}),
      ...(item.category !== undefined ? { category: item.category } : {}),
      ...(item.image !== undefined ? { image: item.image } : {}),
    })),
    ...(doc.additionalInfo !== undefined
      ? { additionalInfo: doc.additionalInfo }
      : {}),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt ?? doc.createdAt,
  };
}

export interface PaginatedPackages {
  data: PackageResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export async function getPackages(
  query: ListPackagesQuery
): Promise<PaginatedPackages> {
  const filter: Filter<PackageDocument> = {
    isDeleted: false,
    isAvailable: true,
  };

  const inactiveManagers = await getDB()
    .collection("user")
    .find(
      { status: { $regex: /^inactive$/i } },
      { projection: { _id: 1 } }
    )
    .toArray();
  const inactiveManagerIds = inactiveManagers.map((user) => String(user._id));
  if (inactiveManagerIds.length > 0) {
    filter.managerId = { $nin: inactiveManagerIds };
  }

  if (query.search) {
    filter.name = { $regex: escapeRegex(query.search), $options: "i" };
  }
  if (query.category && query.category !== "All") {
    filter.category = query.category;
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const price: { $gte?: number; $lte?: number } = {};
    if (query.minPrice !== undefined) price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
    filter.pricePerPerson = price;
  }

  const sortMap: Record<ListPackagesQuery["sort"], Sort> = {
    price_asc: { pricePerPerson: 1, createdAt: -1 },
    price_desc: { pricePerPerson: -1, createdAt: -1 },
    newest: { createdAt: -1 },
  };

  const { page, limit } = query;
  const skip = (page - 1) * limit;
  const sort: Sort = query.featured
    ? { isMostRequested: -1, createdAt: -1 }
    : sortMap[query.sort];

  const [docs, total] = await Promise.all([
    packages()
      .find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .toArray(),
    packages().countDocuments(filter),
  ]);

  return {
    data: docs.map(serializePackage),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPackageById(
  id: string
): Promise<PackageDetailResponse | null> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid package id");
  }

  const doc = await packages().findOne({
    _id: new ObjectId(id),
    isDeleted: false,
  });

  if (!doc) return null;

  let managerInfo: ManagerInfo | null = null;
  if (doc.managerId && ObjectId.isValid(doc.managerId)) {
    const manager = await getDB()
      .collection("user")
      .findOne(
        { _id: new ObjectId(doc.managerId) },
        { projection: { name: 1, email: 1, phone: 1, businessInfo: 1, status: 1 } }
      );

    if (manager) {
      const managerStatus = String(manager.status ?? "active").toLowerCase();
      if (managerStatus !== "active") return null;
      const business = (manager.businessInfo ?? {}) as Record<string, unknown>;
      managerInfo = {
        ...(manager.name ? { name: String(manager.name) } : {}),
        ...(business.businessName
          ? { businessName: String(business.businessName) }
          : {}),
        ...(manager.email ? { email: String(manager.email) } : {}),
        ...(manager.phone ? { phone: String(manager.phone) } : {}),
        ...(business.description
          ? { description: String(business.description) }
          : {}),
        ...(business.address ? { address: String(business.address) } : {}),
      };
    }
  }

  return {
    ...serializePackage(doc),
    managerInfo,
  };
}

export async function getManagerPackages(
  managerId: string
): Promise<PackageResponse[]> {
  const docs = await packages()
    .find({ managerId, isDeleted: false })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(serializePackage);
}

export async function getPackagesForAdmin(): Promise<PackageResponse[]> {
  const docs = await packages().find({}).sort({ createdAt: -1 }).toArray();
  return docs.map(serializePackage);
}

async function assertManagerExists(managerId: string): Promise<void> {
  if (!ObjectId.isValid(managerId)) {
    throw new AppError(400, "Invalid manager id");
  }
  const manager = await getDB()
    .collection("user")
    .findOne(
      { _id: new ObjectId(managerId), role: { $regex: /^manager$/i } },
      { projection: { _id: 1 } }
    );
  if (!manager) {
    throw new AppError(400, "Selected user is not a manager");
  }
}

export async function createPackage(
  input: CreatePackageInput,
  actor: { id: string; role: string }
): Promise<PackageResponse> {
  const role = normalizeRoleValue(actor.role);
  let resolvedManagerId: string | undefined;

  if (role === "MANAGER") {
    resolvedManagerId = actor.id;
  } else if (role === "ADMIN") {
    const requested = input.managerId?.trim();
    if (requested) {
      await assertManagerExists(requested);
      resolvedManagerId = requested;
    }
  } else {
    throw new AppError(403, "You do not have permission to create packages");
  }

  const now = new Date();

  const doc: PackageDocument = {
    _id: new ObjectId(),
    ...(resolvedManagerId ? { managerId: resolvedManagerId } : {}),
    image: input.image,
    name: input.name,
    description: input.description,
    category: input.category,
    pricePerPerson: input.pricePerPerson,
    minGuests: input.minGuests,
    isMostRequested: input.isMostRequested,
    isAvailable: input.isAvailable,
    isDeleted: false,
    menuItems: input.menuItems,
    ...(input.additionalInfo !== undefined
      ? { additionalInfo: input.additionalInfo }
      : {}),
    createdAt: now,
    updatedAt: now,
  };

  await packages().insertOne(doc);
  return serializePackage(doc);
}

async function findOwnedPackage(
  id: string,
  actor: { id: string; role: string }
): Promise<PackageDocument> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid package id");
  }
  const doc = await packages().findOne({
    _id: new ObjectId(id),
    isDeleted: false,
  });
  if (!doc) {
    throw new AppError(404, "Package not found");
  }
  if (actor.role !== "ADMIN" && doc.managerId !== actor.id) {
    throw new AppError(403, "You can only manage your own packages");
  }
  return doc;
}

export async function updatePackage(
  id: string,
  input: UpdatePackageInput,
  actor: { id: string; role: string }
): Promise<PackageResponse> {
  const existing = await findOwnedPackage(id, actor);

  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (input.image !== undefined) update.image = input.image;
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.category !== undefined) update.category = input.category;
  if (input.pricePerPerson !== undefined) update.pricePerPerson = input.pricePerPerson;
  if (input.minGuests !== undefined) update.minGuests = input.minGuests;
  if (input.isMostRequested !== undefined) update.isMostRequested = input.isMostRequested;
  if (input.isAvailable !== undefined) update.isAvailable = input.isAvailable;
  if (input.menuItems !== undefined) update.menuItems = input.menuItems;
  if (input.additionalInfo !== undefined) update.additionalInfo = input.additionalInfo;

  await packages().updateOne({ _id: existing._id }, { $set: update });
  const updated = await packages().findOne({ _id: existing._id });
  if (!updated) throw new AppError(404, "Package not found");
  return serializePackage(updated);
}

export async function softDeletePackage(
  id: string,
  actor: { id: string; role: string }
): Promise<{ _id: string }> {
  const existing = await findOwnedPackage(id, actor);
  await packages().updateOne(
    { _id: existing._id },
    { $set: { isDeleted: true, isAvailable: false, updatedAt: new Date() } }
  );
  return { _id: existing._id.toString() };
}
