
import Project from "../models/Project.js";
import r2 from "../config/r2.js";

import {
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { randomUUID } from "crypto";
import path from "path";

// ========================================
// CLOUDFLARE R2 IMAGE UPLOAD
// ========================================

const uploadToR2 = async (file, folder = "projects") => {
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL;

  if (!bucketName) {
    throw new Error("R2_BUCKET_NAME is missing in .env");
  }

  if (!publicBaseUrl) {
    throw new Error("R2_PUBLIC_BASE_URL is missing in .env");
  }

  const extension = path.extname(file.originalname).toLowerCase();
  const fileName = `${randomUUID()}${extension}`;
  const key = `${folder}/${fileName}`;

  await r2.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  return {
    url: `${publicBaseUrl.replace(/\/$/, "")}/${key}`,
    publicId: key,
  };
};

// ========================================
// DELETE IMAGE FROM R2
// ========================================

const deleteFromR2 = async (key) => {
  if (!key) return;

  await r2.send(
    new DeleteObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
    })
  );
};

// ========================================
// HELPER FUNCTIONS
// ========================================

const parseArray = (value) => {
  if (!value) return [];

  if (Array.isArray(value)) return value;

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
};

const parseBoolean = (value) => {
  if (typeof value === "boolean") return value;
  return value === "true";
};

const cleanupUploadedFiles = async (files) => {
  await Promise.allSettled(
    files.map((file) => deleteFromR2(file.publicId))
  );
};

// ========================================
// CREATE PROJECT
// ========================================

export const createProject = async (req, res) => {
  const uploadedFiles = [];

  try {
    const {
      title,
      type,
      category,
      description,
      liveUrl,
      technologies,
      featured,
      isPublished,
    } = req.body;

    const thumbnail = req.files?.thumbnail?.[0];
    const images = req.files?.images || [];

    if (!title || !type || !description) {
      return res.status(400).json({
        success: false,
        message: "Title, type and description are required.",
      });
    }

    if (!["graphic-design", "web-development"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project type.",
      });
    }

    if (!thumbnail) {
      return res.status(400).json({
        success: false,
        message: "Project thumbnail is required.",
      });
    }

    if (type === "graphic-design" && !category) {
      return res.status(400).json({
        success: false,
        message: "Category is required for graphic design projects.",
      });
    }

    if (type === "web-development" && !liveUrl) {
      return res.status(400).json({
        success: false,
        message: "Website URL is required for web development projects.",
      });
    }

    // Upload thumbnail
    const thumbnailData = await uploadToR2(
      thumbnail,
      `projects/${type}/thumbnails`
    );

    uploadedFiles.push(thumbnailData);

    // Upload additional gallery images
    const imageData = await Promise.all(
      images.map(async (file) => {
        const uploaded = await uploadToR2(
          file,
          `projects/${type}/gallery`
        );

        uploadedFiles.push(uploaded);

        return uploaded;
      })
    );

    const project = await Project.create({
      title,
      type,
      category: type === "graphic-design" ? category : null,
      description,
      thumbnail: thumbnailData,
      images: imageData,
      liveUrl: type === "web-development" ? liveUrl : "",
      technologies: parseArray(technologies),
      featured: parseBoolean(featured),
      isPublished: parseBoolean(isPublished),
    });

    return res.status(201).json({
      success: true,
      message: "Project created successfully.",
      project,
    });
  } catch (error) {
    await cleanupUploadedFiles(uploadedFiles);

    console.error("Create Project Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create project.",
    });
  }
};

// ========================================
// GET ALL PROJECTS
// ========================================

export const getProjects = async (req, res) => {
  try {
    const { type, category, status, featured } = req.query;

    const filter = {};

    if (type) filter.type = type;

    if (category) filter.category = category;

    if (status === "published") {
      filter.isPublished = true;
    } else if (status === "draft") {
      filter.isPublished = false;
    }

    if (featured !== undefined) {
      filter.featured = featured === "true";
    }

    const projects = await Project.find(filter).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("Get Projects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch projects.",
    });
  }
};

// ========================================
// GET SINGLE PROJECT
// ========================================

export const getSingleProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    return res.status(200).json({
      success: true,
      project,
    });
  } catch (error) {
    console.error("Get Single Project Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch project.",
    });
  }
};

// ========================================
// UPDATE PROJECT
// ========================================

export const updateProject = async (req, res) => {
  const uploadedFiles = [];

  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    const {
      title,
      type,
      category,
      description,
      liveUrl,
      technologies,
      featured,
      isPublished,
    } = req.body;

    const newThumbnail = req.files?.thumbnail?.[0];
    const newImages = req.files?.images || [];

    // Upload new thumbnail if provided
    if (newThumbnail) {
      const thumbnailData = await uploadToR2(
        newThumbnail,
        `projects/${type || project.type}/thumbnails`
      );

      uploadedFiles.push(thumbnailData);

      const oldThumbnailKey = project.thumbnail?.publicId;

      project.thumbnail = thumbnailData;

      if (oldThumbnailKey) {
        await deleteFromR2(oldThumbnailKey);
      }
    }

    // Upload new gallery images
    if (newImages.length > 0) {
      const imageData = await Promise.all(
        newImages.map(async (file) => {
          const uploaded = await uploadToR2(
            file,
            `projects/${type || project.type}/gallery`
          );

          uploadedFiles.push(uploaded);

          return uploaded;
        })
      );

      project.images.push(...imageData);
    }

    // Update text fields
    if (title !== undefined) project.title = title;

    if (type !== undefined) project.type = type;

    if (category !== undefined) {
      project.category =
        project.type === "graphic-design" ? category : null;
    }

    if (description !== undefined) {
      project.description = description;
    }

    if (liveUrl !== undefined) {
      project.liveUrl = liveUrl;
    }

    if (technologies !== undefined) {
      project.technologies = parseArray(technologies);
    }

    if (featured !== undefined) {
      project.featured = parseBoolean(featured);
    }

    if (isPublished !== undefined) {
      project.isPublished = parseBoolean(isPublished);
    }

    await project.save();

    return res.status(200).json({
      success: true,
      message: "Project updated successfully.",
      project,
    });
  } catch (error) {
    await cleanupUploadedFiles(uploadedFiles);

    console.error("Update Project Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update project.",
    });
  }
};

// ========================================
// DELETE PROJECT
// ========================================

export const deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    const imageKeys = [
      project.thumbnail?.publicId,
      ...(project.images || []).map((image) => image.publicId),
    ].filter(Boolean);

    // Delete project from MongoDB
    await Project.findByIdAndDelete(req.params.id);

    // Delete images from R2
    const deleteResults = await Promise.allSettled(
      imageKeys.map((key) => deleteFromR2(key))
    );

    const failedDeletes = deleteResults.filter(
      (result) => result.status === "rejected"
    );

    return res.status(200).json({
      success: true,
      message: "Project deleted successfully.",
      storageWarning:
        failedDeletes.length > 0
          ? "Project deleted, but some images could not be removed from R2."
          : null,
    });
  } catch (error) {
    console.error("Delete Project Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete project.",
    });
  }
};

// ========================================
// TOGGLE PUBLISH STATUS
// ========================================

export const togglePublish = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    project.isPublished = !project.isPublished;

    await project.save();

    return res.status(200).json({
      success: true,
      message: project.isPublished
        ? "Project published successfully."
        : "Project unpublished successfully.",
      project,
    });
  } catch (error) {
    console.error("Toggle Publish Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update publish status.",
    });
  }
};
