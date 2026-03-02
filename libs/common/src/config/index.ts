import { APP_CONFIG } from "./app.config";
import { DATABASE_CONFIG } from "./database.config";
import { JWT_CONFIG } from "./jwt.config";
import {MAIL_CONFIG} from './mail.config'
import { AWS_UPLOAD_CONFIG } from "./aws-upload.config";
import { ELASTIC_SEARCH_CONFIG } from "./elastic-search.config";
import { REDIS_CONFIG } from "./redis.config";
import {validationSchema} from './validation'
let configuration = [APP_CONFIG, ELASTIC_SEARCH_CONFIG, REDIS_CONFIG, DATABASE_CONFIG, JWT_CONFIG, MAIL_CONFIG,  AWS_UPLOAD_CONFIG];
export {configuration, validationSchema}