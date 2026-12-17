import { ObjectId, type Collection, type Filter, type Sort } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type {
  CreatePackageInput,
  ListPackagesQuery,
  PackageDocument,
  PackageResponse,
} from "./package.model.js";

function packages(): Collection<PackageDocument> {
  return getDB().collection<PackageDocument>("packages");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializePackage(doc: PackageDocument): PackageResponse {
  return {
    _id: doc._id.toString(),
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
    })),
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

  const [docs, total] = await Promise.all([
    packages()
      .find(filter)
      .sort(sortMap[query.sort])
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

export async function getPackageById(id: string): Promise<PackageResponse | null> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid package id");
  }

  const doc = await packages().findOne({
    _id: new ObjectId(id),
    isDeleted: false,
  });

  return doc ? serializePackage(doc) : null;
}

export async function createPackage(
  input: CreatePackageInput
): Promise<PackageResponse> {
  const now = new Date();

  const doc: PackageDocument = {
    _id: new ObjectId(),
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
    createdAt: now,
    updatedAt: now,
  };

  await packages().insertOne(doc);
  return serializePackage(doc);
}
