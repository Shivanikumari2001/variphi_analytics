import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { exec } from 'child_process';
import { promisify } from 'util';
import {
  existsSync,
  readFileSync,
  unlinkSync,
  mkdirSync,
  writeFileSync,
} from 'fs';
import { join, dirname } from 'path';
import * as m3u8Parser from 'm3u8-parser';
import { parse } from 'mpd-parser';
import { PrismaService } from '../prisma';
import { StreamingType } from '../enums';
import { STORAGE_SERVICE } from '../storage';
import type { IStorageService } from '../storage';
const execAsync = promisify(exec);

interface VideoSegment {
  uri: string;
  duration: number;
}

interface TrimConfig {
  video_path: string;
  image_link: string;
  trim_path: string;
  streaming_key: string;
  camera_detail_id: string | number;
  name: string;
  video_trim_time: number;
  pre_event_id: string;
  segment_ref: string;
}

interface TrimResult {
  success: boolean;
  url?: string;
  error?: string;
}

@Injectable()
export class TrimingService implements OnModuleInit {
  private readonly logger = new Logger(TrimingService.name);
  private readonly TRIM_DELAY = 20000;
  private readonly FFMPEG_CONFIG = {
    VIDEO_CODEC: 'libx265',
    VIDEO_CRF: '28',
    VIDEO_PRESET: 'medium',
    AUDIO_CODEC: 'aac',
    AUDIO_BITRATE: '128k',
  };
  private readonly BASE_TRIM_PATH = '/app/trim-videos';
  private readonly RETRY_ATTEMPTS = 3;
  private readonly RETRY_DELAY = 5000;

  constructor(
    @Inject(STORAGE_SERVICE)
    private readonly storageService: IStorageService,
    private readonly prismaService: PrismaService,
  ) { }


  async onModuleInit() {
    // try {
    //   if (!existsSync(this.BASE_TRIM_PATH)) {
    //     mkdirSync(this.BASE_TRIM_PATH, { recursive: true });
    //     this.logger.log(`Created base directory: ${this.BASE_TRIM_PATH}`);
    //   }
    // } catch (error) {
    //   this.logger.error(`Failed to create base directory: ${error.message}`);
    //   throw new Error('Failed to initialize required directories');
    // }
  }

  async processVideo(
    segment_uri: string,
    camera_detail: any,
    pre_event_id: string,
    image_link: string,
    streaming_type: StreamingType,
  ): Promise<TrimResult> {
    const config: TrimConfig = this.createTrimConfig(
      segment_uri,
      camera_detail,
      pre_event_id,
      image_link,
      streaming_type,
    );

    try {
      await this.validatePaths(config);
      const result = await this.processWithRetry(config, streaming_type);
      return { success: true, url: result };
    } catch (error) {
      this.logger.error(`Failed to process video: ${error.message}`, error.stack);
      return { success: false, error: error.message };
    }
  }

  private async validatePaths(config: TrimConfig): Promise<void> {
    if (!existsSync(config.video_path)) {
      this.logger.error(`Video manifest not found at path: ${config.video_path}`);
      throw new Error(`Video manifest not found at path: ${config.video_path}`);
    }

    if (!existsSync(config.trim_path)) {
      try {
        mkdirSync(config.trim_path, { recursive: true });
        this.logger.log(`Created trim directory: ${config.trim_path}`);
      } catch (error) {
        this.logger.error(`Failed to create trim directory: ${error.message}`);
        throw new Error(`Failed to create trim directory: ${error.message}`);
      }
    }

    try {
      const testFile = join(config.trim_path, '.trim');
      writeFileSync(testFile, '');
      unlinkSync(testFile);
    } catch (error) {
      this.logger.error(`Directory permissions check failed: ${error.message}`);
      throw new Error(`Invalid directory permissions: ${error.message}`);
    }
  }

  private createTrimConfig(
    segment_uri: string,
    camera_detail: any,
    pre_event_id: string,
    image_link: any,
    streaming_type: StreamingType,
  ): TrimConfig {
    const { video_trim_time, id, name, streaming_key } = camera_detail;
    const extension = streaming_type === StreamingType.hls ? 'm3u8' : 'mpd';

    return {
      video_path: `/tmp/${streaming_type}/${name}/${streaming_key}.${extension}`,
      trim_path: this.BASE_TRIM_PATH,
      streaming_key,
      camera_detail_id: id,
      name,
      video_trim_time,
      pre_event_id,
      segment_ref: segment_uri,
      image_link
    };
  }

  private async processWithRetry(
    config: TrimConfig,
    streaming_type: StreamingType,
  ): Promise<string> {
    for (let attempt = 1; attempt <= this.RETRY_ATTEMPTS; attempt++) {
      try {
        return await this.delayedProcessing(config, streaming_type);
      } catch (error) {
        if (attempt === this.RETRY_ATTEMPTS) throw error;
        await new Promise(resolve => setTimeout(resolve, this.RETRY_DELAY));
        this.logger.warn(`Retry attempt ${attempt} for video processing`);
      }
    }
    throw new Error('All retry attempts failed');
  }

  private async delayedProcessing(
    config: TrimConfig,
    streaming_type: StreamingType,
  ): Promise<string> {
    await new Promise(resolve => setTimeout(resolve, this.TRIM_DELAY));

    const manifest = await this.parseManifest(config.video_path, streaming_type);
    const segments = await this.processManifest(manifest, streaming_type);


    if (!segments?.length) {
      throw new Error('No segments found in manifest');
    }

    const target_segment_index = streaming_type === StreamingType.hls
      ? segments.findIndex(segment => segment.uri === config.segment_ref)
      : config.segment_ref;

    console.log("target_segment_index", target_segment_index)

    if (target_segment_index === -1) {
      throw new Error(`Segment not found: ${config.segment_ref}`);
    }

    const { start_index, end_index } = this.calculateTrimIndices(
      segments,
      target_segment_index,
      config.video_trim_time,
    );

    console.log("start_index, end_index", start_index, end_index)

    return this.trimAndUploadVideo(
      segments,
      target_segment_index,
      start_index,
      end_index,
      config,
      streaming_type,
    );
  }

  private async parseManifest(
    videoPath: string,
    streaming_type: StreamingType,
  ) {
    const content = readFileSync(videoPath, 'utf8');
    return streaming_type === StreamingType.hls
      ? this.parseHLSManifest(content)
      : parse(content);
  }

  private parseHLSManifest(content: string) {
    const parser = new m3u8Parser.Parser();
    parser.push(content);
    parser.end();
    return parser.manifest;
  }

  private async processManifest(manifest: any, streaming_type: StreamingType) {
    return streaming_type === StreamingType.hls
      ? manifest.segments
      : manifest.playlists[0]?.segments;
  }

  private calculateTrimIndices(
    segments: VideoSegment[],
    target_segment_index: number,
    videoTrimTime: number,
  ) {
    let totalDuration = 0;
    let start_index = target_segment_index;
    let end_index = target_segment_index;

    while (
      totalDuration < videoTrimTime &&
      (start_index > 0 || end_index < segments.length - 1)
    ) {
      if (start_index > 0) {
        start_index--;
        totalDuration += segments[start_index].duration;
      }
      if (totalDuration >= videoTrimTime) break;

      if (end_index < segments.length - 1) {
        end_index++;
        totalDuration += segments[end_index].duration;
      }
    }

    return { start_index, end_index, totalDuration };
  }

  private async trimAndUploadVideo(
    segments: VideoSegment[],
    target_segment_index: number,
    start_index: number,
    end_index: number,
    config: TrimConfig,
    streaming_type: StreamingType,
  ): Promise<string> {
    const tempConcatFile = join(config.trim_path, `concat-${Date.now()}.txt`);
    const outputFilePath = join(config.trim_path, `output-${Date.now()}.mp4`);

    try {
      const concatContent = this.generateConcatContent(
        segments,
        start_index,
        end_index,
        config,
        streaming_type,
      );
      writeFileSync(tempConcatFile, concatContent);

      const ffmpegCommand = this.buildFfmpegCommand(
        tempConcatFile,
        outputFilePath,
        config.video_trim_time,
        streaming_type,
      );

      await execAsync(ffmpegCommand);

      if (!existsSync(outputFilePath)) {
        throw new Error('FFmpeg failed to generate output file');
      }

      const fileContent = readFileSync(outputFilePath);
      const s3Path = this.generateS3Path(
        config,
        segments,
        target_segment_index,
        start_index,
        end_index,
      );

      const s3_url = await this.storageService.uploadFullFile(fileContent, s3Path);

      if (!s3_url) {
        throw new Error('Failed to upload file to S3');
      }

      await this.updateDatabase(config.pre_event_id, config.image_link, s3_url);
      return s3_url;

    } catch (error) {
      throw new Error(`Failed to process video: ${error.message}`);
    } finally {
      this.cleanupFiles(tempConcatFile, outputFilePath);
    }
  }

  private generateConcatContent(
    segments: VideoSegment[],
    startIndex: number,
    endIndex: number,
    config: TrimConfig,
    streamingType: StreamingType,
  ): string {
    const baseDir = dirname(config.video_path);
    const selectedSegments = segments.slice(startIndex, endIndex + 1);

    if (streamingType === StreamingType.dash) {
      return [
        `file '${join(baseDir, `${config.streaming_key}-init.m4v`)}'`,
        ...selectedSegments.map(
          (segment) => `file '${join(baseDir, segment.uri)}'`,
        ),
      ].join('\n');
    }

    return selectedSegments
      .map((segment) => `file '${join(baseDir, segment.uri)}'`)
      .join('\n');
  }

  private buildFfmpegCommand(
    concatFile: string,
    outputPath: string,
    duration: number,
    streamingType: StreamingType,
  ): string {
    if (streamingType === StreamingType.dash) {
      return `ffmpeg -f concat -safe 0 -i ${concatFile} -c copy ${outputPath}`;
    }

    const { VIDEO_CODEC, VIDEO_CRF, VIDEO_PRESET, AUDIO_CODEC, AUDIO_BITRATE } = this.FFMPEG_CONFIG;
    return (
      `ffmpeg -f concat -safe 0 -i ${concatFile} -t ${duration} ` +
      `-c:v ${VIDEO_CODEC} -crf ${VIDEO_CRF} -preset ${VIDEO_PRESET} ` +
      `-c:a ${AUDIO_CODEC} -b:a ${AUDIO_BITRATE} ${outputPath}`
    );
  }

  private generateS3Path(
    config: TrimConfig,
    segments: VideoSegment[],
    target_segment_index: number,
    start_index: number,
    end_index: number,
  ): string {
    //return `trim-videos/${Date.now()}_${config.camera_detail_id}_${segments[target_segment_index].uri}_${segments[start_index].uri}_${segments[end_index].uri}.mp4`;
    return `trim-videos/${config.camera_detail_id}_${config.segment_ref}.mp4`;
  }

  private async updateDatabase(preEventId: string, imageLink: string, videoLink: string) {
    try {
      const db: any = this.prismaService;
      const updateResult = await db.preEventCapture.updateMany({
        where: {
          OR: [
            { id: preEventId },
            { image_link: imageLink }
          ]
        },
        data: { video_link: videoLink }
      });

      if (updateResult.count === 0) {
        console.log(`No records found to update for preEventId: ${preEventId} or imageLink: ${imageLink}`);
      } else {
        console.log(`Updated ${updateResult.count} records with video link`);
      }
    } catch (error) {
      throw new Error(`Database update failed: ${error.message}`);
    }
  }

  private cleanupFiles(...files: string[]) {
    files.forEach((file) => {
      if (existsSync(file)) {
        try {
          unlinkSync(file);
        } catch (error) {
          this.logger.warn(`Failed to delete file ${file}: ${error.message}`);
        }
      }
    });
  }
}