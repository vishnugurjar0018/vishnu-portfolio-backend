
import Admin from "../models/Admin.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import r2 from "../config/r2.js";

import {
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

import { randomUUID } from "crypto";
import path from "path";

// Generate JWT
const generateToken = (adminId) => {
  return jwt.sign(
    { id: adminId },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
};

// Remove password from response
const adminResponse = (admin) => {
  const data = admin.toObject();
  delete data.password;
  return data;
};

// Delete image from R2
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
// ADMIN LOGIN
// ========================================

export const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const admin = await Admin.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      admin.password
    );

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const token = generateToken(admin._id);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      token,
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Admin Login Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ========================================
// GET ADMIN PROFILE
// ========================================

export const getAdminProfile = async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin.id);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin not found.",
      });
    }

    return res.status(200).json({
      success: true,
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Get Admin Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ========================================
// UPDATE ADMIN PROFILE
// ========================================

export const updateAdminProfile = async (req, res) => {
  try {
    const allowedFields = [
      "name",
      "role",
      "tagline",
      "about",
      "phone",
      "location",
      "website",
      "instagram",
      "linkedin",
      "github",
      "skills",
    ];

    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    });

    const admin = await Admin.findByIdAndUpdate(
      req.admin.id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Update Admin Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ========================================
// UPDATE ADMIN CREDENTIALS
// ========================================

export const updateAdminCredentials = async (req, res) => {
  try {
    const { currentPassword, newEmail, newPassword } = req.body;

    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password is required.",
      });
    }

    if (!newEmail && !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Enter a new email or a new password.",
      });
    }

    if (newPassword && newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "New password must contain at least 8 characters.",
      });
    }

    const admin = await Admin.findById(req.admin.id);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin not found.",
      });
    }

    const isMatch = await bcrypt.compare(
      currentPassword,
      admin.password
    );

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    // Update email only when provided
    if (newEmail) {
      const normalizedEmail = newEmail.trim().toLowerCase();

      if (!normalizedEmail) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email.",
        });
      }

      const emailExists = await Admin.findOne({
        email: normalizedEmail,
        _id: { $ne: admin._id },
      });

      if (emailExists) {
        return res.status(409).json({
          success: false,
          message: "This email is already in use.",
        });
      }

      admin.email = normalizedEmail;
    }

    // Update password only when provided
    if (newPassword) {
      admin.password = await bcrypt.hash(newPassword, 12);
    }

    await admin.save();

    const token = generateToken(admin._id);

    return res.status(200).json({
      success: true,
      message: "Login credentials updated successfully.",
      token,
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Update Admin Credentials Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ========================================
// UPLOAD ADMIN PROFILE PHOTO
// ========================================

export const uploadAdminPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image.",
      });
    }

    const admin = await Admin.findById(req.admin.id);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin not found.",
      });
    }

    const bucketName = process.env.R2_BUCKET_NAME;
    const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL;

    if (!bucketName || !publicBaseUrl) {
      throw new Error("R2 configuration is missing.");
    }

    const extension = path.extname(
      req.file.originalname
    ).toLowerCase();

    const fileName = `${randomUUID()}${extension}`;
    const key = `admin/profile/${fileName}`;

    // Upload new image
    await r2.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: req.file.buffer,
        ContentType: req.file.mimetype,
      })
    );

    const oldImageKey = admin.profileImageKey;

    admin.profileImage =
      `${publicBaseUrl.replace(/\/$/, "")}/${key}`;

    admin.profileImageKey = key;

    await admin.save();

    // Delete previous image after successful save
    if (oldImageKey) {
      try {
        await deleteFromR2(oldImageKey);
      } catch (deleteError) {
        console.error(
          "Old profile image delete error:",
          deleteError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Profile photo updated successfully.",
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Upload Admin Photo Error:", error);

    return res.status(500).json({
      success: false,
      message:
        error.message || "Failed to upload profile photo.",
    });
  }
};

// ========================================
// DELETE ADMIN PROFILE PHOTO
// ========================================

export const deleteAdminPhoto = async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin.id);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin not found.",
      });
    }

    const oldImageKey = admin.profileImageKey;

    admin.profileImage = "";
    admin.profileImageKey = "";

    await admin.save();

    if (oldImageKey) {
      try {
        await deleteFromR2(oldImageKey);
      } catch (deleteError) {
        console.error("R2 Image Delete Error:", deleteError);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Profile photo removed successfully.",
      admin: adminResponse(admin),
    });
  } catch (error) {
    console.error("Delete Admin Photo Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
