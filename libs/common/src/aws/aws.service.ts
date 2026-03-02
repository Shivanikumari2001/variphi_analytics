import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Upload } from '@aws-sdk/lib-storage';
import {
  S3Client,
  UploadPartCommand,
  CreateMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  ListPartsCommand,
  DeleteObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { IStorageService } from '../storage/storage.interface';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetObjectCommand } from '@aws-sdk/client-s3';

@Injectable()
export class AWSService implements IStorageService {
  private bucketName: string;
  private s3: S3Client;

  constructor(private readonly configService: ConfigService) {
    this.bucketName = this.configService.getOrThrow('UPLOAD.S3_BUCKET_NAME');

    this.s3 = new S3Client({
      region: this.configService.getOrThrow('UPLOAD.S3_REGION'),
      credentials: {
        accessKeyId: this.configService.getOrThrow('UPLOAD.ACCESS_KEY_ID'),
        secretAccessKey: this.configService.getOrThrow(
          'UPLOAD.ACCESS_KEY_SECRET',
        ),
      },
      useAccelerateEndpoint: false,
    });
  }

  // Upload a file to AWS S3
  async uploadFullFile(file, key) {
    const params = {
      Bucket: this.bucketName,
      Key: key, // File name you want to save as in S3
      Body: file,
      ContentType: 'video/mp4',
    };

    try {
      const uploadParallel = new Upload({
        params: params,
        client: this.s3,
        queueSize: 4,
        partSize: 5542880,
        leavePartsOnError: false,
      });

      uploadParallel.on('httpUploadProgress', (progress) => {
        console.log('progress-->', progress);
      });

      // after completion of upload
      const { Location } = await uploadParallel.done();
      //console.log('Location', Location);
      return Location;
    } catch (error) {
      throw error;
    }
  }

  async initiateUpload(file_name) {
    try {
      const params = {
        Bucket: this.bucketName,
        Key: `videos/${file_name}`,
      };
      const command = new CreateMultipartUploadCommand(params);
      const upload = await this.s3.send(command);
      return upload;
    } catch (error) {
      throw error;
    }
  }

  async uploadPartialFile(file, file_name, index, upload_id) {
    try {
      const params = {
        Bucket: this.bucketName,
        Key: `videos/${file_name}`,
        Body: file.buffer,
        PartNumber: Number(index) + 1,
        UploadId: upload_id,
      };

      const command = new UploadPartCommand(params);
      const data = await this.s3.send(command);
      return data;
    } catch (error) {
      throw error;
    }
  }

  async completeUpload(file_name, upload_id) {
    try {
      const listPartsParam = {
        Bucket: this.bucketName,
        Key: `videos/${file_name}`,
        UploadId: upload_id,
      };

      const listPartsCommand = new ListPartsCommand(listPartsParam);

      const { Parts } = await this.s3.send(listPartsCommand);

      const parts = [];
      Parts.forEach((part) => {
        parts.push({
          ETag: part.ETag,
          PartNumber: part.PartNumber,
        });
      });

      const completeParams = {
        Bucket: this.bucketName,
        Key: `videos/${file_name}`,
        UploadId: upload_id,
        MultipartUpload: { Parts: parts },
      };

      const completeCommand = new CompleteMultipartUploadCommand(
        completeParams,
      );
      await this.s3.send(completeCommand);
      return {
        response: { media_url: file_name },
      };
    } catch (error) {
      throw error;
    }
  }

  async uploadFile(buffer: Buffer, key: string) {
    const upload = new Upload({
      client: this.s3,
      params: {
        Bucket: this.bucketName,
        Key: key,
        Body: buffer,
      },
    });
    try {
      await upload.done();
      return key;
    } catch (error) {
      throw error;
    }
  }

  // Rename uploadToS3 to uploadToStorage to match interface
  async uploadToStorage(key: string, buffer: Buffer, fileName: string): Promise<string> {
    try {
      const uploadParams = {
        Bucket: this.bucketName,
        Key: key,
        Body: buffer,
        ContentType: this.getContentType(fileName),
        ContentDisposition: 'inline',
      };
      await this.s3.send(new PutObjectCommand(uploadParams));
      return key;
    } catch (error) {
      console.error(`Error uploading ${fileName} to S3:`, error);
      throw error;
    }
  }

  async deleteImage(key: string): Promise<void> {
    const deleteCommand = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });
    try {
      await this.s3.send(deleteCommand);
    } catch (error) {
      throw error;
    }
  }

  async generateSignedUrl(path: string, usePresignedUrl: boolean = false) {
    try {
      if (usePresignedUrl) {
        // Generate presigned URL
        const params = {
          Bucket: this.bucketName,
          Key: path,
          Expires: 7 * 24 * 60 * 60, // 7 days in seconds
        };

        const media_url = await getSignedUrl(
          this.s3,
          new GetObjectCommand(params),
        );
        return {
          response: { media_url },
        };
      } else {
        // Return public URL
        const publicUrl = this.generatePublicByKey(path);
        return {
          response: { media_url: publicUrl },
        };
      }
    } catch (error) {
      throw error;
    }
  }

  // Determine content type based on file extension
  private getContentType(fileName: string): string {
    const extension = fileName.split('.').pop().toLowerCase();
    switch (extension) {
      case 'jpg':
      case 'jpeg':
        return 'image/jpeg';
      case 'png':
        return 'image/png';
      case 'pdf':
        return 'application/pdf';
      default:
        return 'application/octet-stream';
    }
  }

  generatePublicByKey(key) {
    return `https://${this.bucketName}.s3.ap-south-1.amazonaws.com/${key}`;
  }
}
