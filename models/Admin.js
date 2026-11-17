
import mongoose from "mongoose";

const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
    },

    name: {
      type: String,
      default: "Vishnu Gurjar",
    },

    role: {
      type: String,
      default: "Graphic Designer & Full Stack Developer",
    },

    tagline: {
      type: String,
      default: "I create meaningful designs and modern digital experiences.",
    },

    about: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      default: "",
    },

    location: {
      type: String,
      default: "Jaipur, Rajasthan, India",
    },

    website: {
      type: String,
      default: "",
    },

    instagram: {
      type: String,
      default: "",
    },

    linkedin: {
      type: String,
      default: "",
    },

    github: {
      type: String,
      default: "",
    },

    skills: {
      type: String,
      default: "",
    },

    profileImage: {
      type: String,
      default: "",
    },

    // Cloudflare R2 object key
    profileImageKey: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

const Admin =
  mongoose.models.Admin || mongoose.model("Admin", adminSchema);

export default Admin;
