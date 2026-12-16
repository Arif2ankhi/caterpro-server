import { ObjectId, type Collection, type Filter } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type {
  CategoryDocument,
  CategoryResponse,
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.model.js";

function categories(): Collection<CategoryDocument> {
  return getDB().collection<CategoryDocument>("categories");
}

function toCategoryResponse(doc: CategoryDocument): CategoryResponse {
  return {
    _id: doc._id.toString(),
    name: doc.name,
    description: doc.description,
    image: doc.image,
    createdAt: doc.createdAt,
  };
}

function parseCategoryId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid category id");
  }
  return new ObjectId(id);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function ensureUniqueName(name: string, excludeId?: ObjectId): Promise<void> {
  const filter: Filter<CategoryDocument> = {
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existing = await categories().findOne(filter);
  if (existing) {
    throw new AppError(409, "A category with this name already exists");
  }
}

export async function listCategories(): Promise<CategoryResponse[]> {
  const docs = await categories().find().sort({ name: 1 }).toArray();
  return docs.map(toCategoryResponse);
}

export async function getCategoryById(id: string): Promise<CategoryResponse> {
  const _id = parseCategoryId(id);
  const doc = await categories().findOne({ _id });
  if (!doc) {
    throw new AppError(404, "Category not found");
  }
  return toCategoryResponse(doc);
}

export async function createCategory(
  input: CreateCategoryInput
): Promise<CategoryResponse> {
  await ensureUniqueName(input.name);

  const doc: CategoryDocument = {
    _id: new ObjectId(),
    name: input.name,
    description: input.description,
    image: input.image,
    createdAt: new Date(),
  };

  await categories().insertOne(doc);
  return toCategoryResponse(doc);
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput
): Promise<CategoryResponse> {
  const _id = parseCategoryId(id);
  const existing = await categories().findOne({ _id });
  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  if (input.name !== undefined) {
    await ensureUniqueName(input.name, _id);
  }

  const update: Partial<Pick<CategoryDocument, "name" | "description" | "image">> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.image !== undefined) update.image = input.image;

  if (Object.keys(update).length === 0) {
    throw new AppError(400, "No fields provided to update");
  }

  await categories().updateOne({ _id }, { $set: update });

  const updated = await categories().findOne({ _id });
  if (!updated) {
    throw new AppError(404, "Category not found");
  }
  return toCategoryResponse(updated);
}

export async function deleteCategory(id: string): Promise<{ _id: string }> {
  const _id = parseCategoryId(id);
  const existing = await categories().findOne({ _id });
  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  const packagesInUse = await getDB()
    .collection("packages")
    .countDocuments({ categoryId: _id });

  if (packagesInUse > 0) {
    throw new AppError(
      409,
      "Category is in use by existing packages and cannot be deleted"
    );
  }

  await categories().deleteOne({ _id });
  return { _id: id };
}
