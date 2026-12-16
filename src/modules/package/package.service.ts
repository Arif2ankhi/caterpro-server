import { ObjectId, type Collection, type Filter, type Sort } from "mongodb";
import type { AuthUser } from "../../infrastructure/auth.middleware.js";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type {
  BusinessInfo,
  CreatePackageInput,
  ListPackagesQuery,
  MenuItemDocument,
  MenuItemInput,
  MenuItemResponse,
  PackageDetailResponse,
  PackageDocument,
  PackageResponse,
  UpdatePackageInput,
} from "./package.model.js";

function packages(): Collection<PackageDocument> {
  return getDB().collection<PackageDocument>("packages");
}

function toObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new AppError(400, `Invalid ${label} id`);
  }
  return new ObjectId(value);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeMenuItem(item: MenuItemDocument): MenuItemResponse {
  return {
    _id: item._id.toString(),
    name: item.name,
    ...(item.image !== undefined ? { image: item.image } : {}),
    description: item.description,
    category: item.category,
    isAvailable: item.isAvailable,
    isDeleted: item.isDeleted,
    createdAt: item.createdAt,
  };
}

function serializePackage(doc: PackageDocument): PackageResponse {
  return {
    _id: doc._id.toString(),
    managerId: doc.managerId,
    categoryId: doc.categoryId.toString(),
    name: doc.name,
    description: doc.description,
    image: doc.image,
    pricePerPerson: doc.pricePerPerson,
    minGuests: doc.minGuests,
    menuItems: doc.menuItems
      .filter((item) => !item.isDeleted)
      .map(serializeMenuItem),
    ...(doc.additionalInfo !== undefined
      ? { additionalInfo: doc.additionalInfo }
      : {}),
    isAvailable: doc.isAvailable,
    isDeleted: doc.isDeleted,
    createdAt: doc.createdAt,
  };
}

function buildMenuItem(
  input: MenuItemInput,
  existing?: MenuItemDocument
): MenuItemDocument {
  const _id =
    input._id && ObjectId.isValid(input._id)
      ? new ObjectId(input._id)
      : (existing?._id ?? new ObjectId());

  return {
    _id,
    name: input.name,
    ...(input.image ? { image: input.image } : {}),
    description: input.description,
    category: input.category,
    isAvailable: input.isAvailable ?? existing?.isAvailable ?? true,
    isDeleted: input.isDeleted ?? existing?.isDeleted ?? false,
    createdAt: existing?.createdAt ?? new Date(),
  };
}

function buildMenuItems(
  inputs: MenuItemInput[],
  existingItems: MenuItemDocument[] = []
): MenuItemDocument[] {
  const existingById = new Map(
    existingItems.map((item) => [item._id.toString(), item])
  );
  return inputs.map((input) => {
    const match = input._id ? existingById.get(input._id) : undefined;
    return buildMenuItem(input, match);
  });
}

async function ensureCategoryExists(categoryId: ObjectId): Promise<void> {
  const category = await getDB()
    .collection("categories")
    .findOne({ _id: categoryId });
  if (!category) {
    throw new AppError(404, "Category not found");
  }
}

function assertCanManage(doc: PackageDocument, user: AuthUser): void {
  if (user.role === "ADMIN") return;
  if (user.role === "MANAGER" && doc.managerId === user.id) return;
  throw new AppError(403, "You can only manage your own packages");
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

export async function listPackages(
  query: ListPackagesQuery
): Promise<PaginatedPackages> {
  const filter: Filter<PackageDocument> = {
    isDeleted: { $ne: true },
    isAvailable: true,
  };

  if (query.search) {
    filter.name = { $regex: escapeRegex(query.search), $options: "i" };
  }
  if (query.categoryId) {
    filter.categoryId = toObjectId(query.categoryId, "category");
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

export async function getPackageById(id: string): Promise<PackageDetailResponse> {
  const _id = toObjectId(id, "package");
  const doc = await packages().findOne({ _id, isDeleted: { $ne: true } });
  if (!doc) {
    throw new AppError(404, "Package not found");
  }

  const db = getDB();
  const [managerDoc, categoryDoc] = await Promise.all([
    ObjectId.isValid(doc.managerId)
      ? db
          .collection("user")
          .findOne(
            { _id: new ObjectId(doc.managerId) },
            { projection: { name: 1, businessInfo: 1 } }
          )
      : Promise.resolve(null),
    db
      .collection("categories")
      .findOne({ _id: doc.categoryId }, { projection: { name: 1 } }),
  ]);

  return {
    ...serializePackage(doc),
    manager: managerDoc
      ? {
          name: String(managerDoc.name ?? ""),
          businessInfo:
            (managerDoc.businessInfo as BusinessInfo | null | undefined) ?? null,
        }
      : null,
    category: categoryDoc
      ? {
          _id: categoryDoc._id.toString(),
          name: String(categoryDoc.name ?? ""),
        }
      : null,
  };
}

export async function listMyPackages(managerId: string): Promise<PackageResponse[]> {
  const docs = await packages()
    .find({ managerId, isDeleted: { $ne: true } })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(serializePackage);
}

export async function createPackage(
  managerId: string,
  input: CreatePackageInput
): Promise<PackageResponse> {
  const categoryId = toObjectId(input.categoryId, "category");
  await ensureCategoryExists(categoryId);

  const doc: PackageDocument = {
    _id: new ObjectId(),
    managerId,
    categoryId,
    name: input.name,
    description: input.description,
    image: input.image,
    pricePerPerson: input.pricePerPerson,
    minGuests: input.minGuests,
    menuItems: buildMenuItems(input.menuItems),
    ...(input.additionalInfo !== undefined
      ? { additionalInfo: input.additionalInfo }
      : {}),
    isAvailable: input.isAvailable,
    isDeleted: false,
    createdAt: new Date(),
  };

  await packages().insertOne(doc);
  return serializePackage(doc);
}

export async function updatePackage(
  id: string,
  input: UpdatePackageInput,
  user: AuthUser
): Promise<PackageResponse> {
  const _id = toObjectId(id, "package");
  const existing = await packages().findOne({ _id, isDeleted: { $ne: true } });
  if (!existing) {
    throw new AppError(404, "Package not found");
  }
  assertCanManage(existing, user);

  const update: Partial<PackageDocument> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.image !== undefined) update.image = input.image;
  if (input.pricePerPerson !== undefined) {
    update.pricePerPerson = input.pricePerPerson;
  }
  if (input.minGuests !== undefined) update.minGuests = input.minGuests;
  if (input.additionalInfo !== undefined) {
    update.additionalInfo = input.additionalInfo;
  }
  if (input.isAvailable !== undefined) update.isAvailable = input.isAvailable;
  if (input.categoryId !== undefined) {
    const categoryId = toObjectId(input.categoryId, "category");
    await ensureCategoryExists(categoryId);
    update.categoryId = categoryId;
  }
  if (input.menuItems !== undefined) {
    update.menuItems = buildMenuItems(input.menuItems, existing.menuItems);
  }

  if (Object.keys(update).length === 0) {
    throw new AppError(400, "No fields provided to update");
  }

  await packages().updateOne({ _id }, { $set: update });

  const updated = await packages().findOne({ _id });
  if (!updated) {
    throw new AppError(404, "Package not found");
  }
  return serializePackage(updated);
}

export async function deletePackage(
  id: string,
  user: AuthUser
): Promise<{ _id: string; isDeleted: true }> {
  const _id = toObjectId(id, "package");
  const existing = await packages().findOne({ _id, isDeleted: { $ne: true } });
  if (!existing) {
    throw new AppError(404, "Package not found");
  }
  assertCanManage(existing, user);

  await packages().updateOne({ _id }, { $set: { isDeleted: true } });
  return { _id: id, isDeleted: true };
}
