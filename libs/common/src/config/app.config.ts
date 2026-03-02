export const APP_CONFIG = () => {
  return {
    APP_URL:  process.env['APP_URL'],
    KAFKA_BROKER: process.env['KAFKA_BROKER'],
    APP_NAME: process.env['APP_NAME'],
    APP_PORT: process.env['APP_PORT'],
    APP_ENV: process.env['NODE_ENV'],
    VARIPHI_SECRET_KEY:process.env['VARIPHI_SECRET_KEY']
  };
};
