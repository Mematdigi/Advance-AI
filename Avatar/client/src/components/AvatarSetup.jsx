import React, { useState } from "react";

export default function AvatarSetup({ onSave }) {
  const [name, setName] = useState("");
  const [preview, setPreview] = useState(""); // base64 or dicebear URL

  // read file as base64
  const readFileAsDataURL = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await readFileAsDataURL(file);
    setPreview(base64);
  };

  const generateAvatar = () => {
    if (!name.trim()) return alert("Please enter your name first.");
    const styles = [
      "big-ears",
      "big-ears-neutral",
      "adventurer",
      "avataaars",
      "croodles",
      "fun-emoji",
      "thumbs",
    ];
    const style = styles[Math.floor(Math.random() * styles.length)];
    const url = `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(
      name
    )}&backgroundColor=ffffff&radius=50`;
    setPreview(url);
  };

  const handleSave = () => {
    if (!name.trim()) {
      alert("Please enter your name.");
      return;
    }
    const avatarData = {
      name,
      avatarUrl:
        preview ||
        `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(
          name
        )}`,
    };

    // ✅ correct key + verified save
    localStorage.setItem("avatarProfile", JSON.stringify(avatarData));
    console.log("✅ avatarProfile saved:", avatarData);

    if (typeof onSave === "function") onSave(avatarData);
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
      <div className="bg-white p-6 rounded-2xl shadow-lg w-80">
        <h2 className="text-xl font-semibold text-center mb-4">
          Create Your Avatar
        </h2>

        <input
          type="text"
          placeholder="Enter your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full border px-3 py-2 rounded mb-3"
        />

        <div className="flex flex-col items-center">
          <input type="file" accept="image/*" onChange={handleUpload} />
          <button
            onClick={generateAvatar}
            className="mt-3 text-sm text-blue-600 hover:underline"
          >
            or Generate Random Avatar
          </button>
        </div>

        {preview && (
          <img
            src={preview}
            alt="preview"
            className="w-24 h-24 rounded-full mx-auto mt-3 object-cover border"
          />
        )}

        <button
          onClick={handleSave}
          className="w-full mt-4 bg-black text-white py-2 rounded hover:bg-gray-800"
        >
          Save Avatar
        </button>
      </div>
    </div>
  );
}
