/* =========================================
   MY KHATA — CATEGORY MANAGEMENT SERVICE
   ========================================= */

(function () {
  "use strict";

  const CATEGORY_TYPES = ["income", "expense"];

  function getContext(permission) {
    return AppKhataContext.requirePermission(permission);
  }

  function getRepository(khataId) {
    return AppRepositories.forKhata(
      "categories",
      khataId
    );
  }

  function validateCategory(data) {
    if (!AppUtils.isObject(data)) {
      throw new Error("Invalid category information.");
    }

    if (!AppUtils.isNonEmptyString(data.name)) {
      throw new Error("Category name is required.");
    }

    if (!CATEGORY_TYPES.includes(data.type)) {
      throw new Error("Category type must be income or expense.");
    }

    return true;
  }

  function create(data) {
    const context = getContext("canManageSettings");

    validateCategory(data);

    const repository = getRepository(context.khataId);

    const name = data.name.trim();

    const duplicate = repository.findAll({
      type: data.type
    }).some(function (category) {
      return (
        category.isActive &&
        category.name.toLowerCase() === name.toLowerCase()
      );
    });

    if (duplicate) {
      throw new Error("This category already exists.");
    }

    const category = AppModels.createCategory({
      khataId: context.khataId,
      createdBy: context.user.id,
      name: name,
      type: data.type,
      icon: data.icon || "",
      color: data.color || ""
    });

    const saved = repository.insert(category);

    AppEvents.emit("category:created", {
      categoryId: saved.id,
      khataId: context.khataId,
      type: saved.type
    });

    return saved;
  }

  function getAll(type, includeInactive) {
    const context = AppKhataContext.requireContext();

    if (
      type !== undefined &&
      !CATEGORY_TYPES.includes(type)
    ) {
      throw new Error("Invalid category type.");
    }

    const repository = getRepository(context.khataId);

    let categories = repository.findAll();

    if (type) {
      categories = categories.filter(function (category) {
        return category.type === type;
      });
    }

    if (includeInactive !== true) {
      categories = categories.filter(function (category) {
        return category.isActive === true;
      });
    }

    return categories.sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
  }

  function getById(categoryId) {
    const context = AppKhataContext.requireContext();

    return getRepository(
      context.khataId
    ).findById(categoryId);
  }

  function update(categoryId, changes) {
    const context = getContext("canManageSettings");

    if (!AppUtils.isObject(changes)) {
      throw new Error("Invalid category update.");
    }

    const repository = getRepository(context.khataId);

    const existing = repository.findById(categoryId);

    if (!existing) {
      throw new Error("Category not found.");
    }

    const safeChanges = {};

    if (changes.name !== undefined) {
      if (!AppUtils.isNonEmptyString(changes.name)) {
        throw new Error("Category name cannot be empty.");
      }

      const newName = changes.name.trim();

      const duplicate = repository.findAll({
        type: existing.type
      }).some(function (category) {
        return (
          category.id !== categoryId &&
          category.isActive &&
          category.name.toLowerCase() === newName.toLowerCase()
        );
      });

      if (duplicate) {
        throw new Error("This category name already exists.");
      }

      safeChanges.name = newName;
    }

    ["icon", "color"].forEach(function (field) {
      if (changes[field] !== undefined) {
        safeChanges[field] = String(changes[field]);
      }
    });

    const updated = repository.update(
      categoryId,
      safeChanges
    );

    AppEvents.emit("category:updated", {
      categoryId: categoryId,
      khataId: context.khataId
    });

    return updated;
  }

  function archive(categoryId) {
    const context = getContext("canManageSettings");

    const repository = getRepository(context.khataId);

    const category = repository.findById(categoryId);

    if (!category) {
      throw new Error("Category not found.");
    }

    const updated = repository.update(
      categoryId,
      {
        isActive: false,
        archivedAt: new Date().toISOString()
      }
    );

    AppEvents.emit("category:archived", {
      categoryId: categoryId,
      khataId: context.khataId
    });

    return updated;
  }

  window.AppCategoryService = Object.freeze({
    create,
    getAll,
    getById,
    update,
    archive
  });

})();
