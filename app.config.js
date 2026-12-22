module.exports = ({ config }) => {
  const baseUrl = process.env.FIELDNOTE_BASE_URL;
  if (!baseUrl) return config;
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl },
  };
};
