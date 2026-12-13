export const formatUserRef = (userId) => {
  const numericId = Number(userId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error(`userId tidak valid untuk user_ref: ${userId}`);
  }
  return `USR-${String(numericId).padStart(4, '0')}`;
};