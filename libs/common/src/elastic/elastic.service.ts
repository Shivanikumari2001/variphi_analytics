import { Inject, Injectable } from '@nestjs/common';
import { ElasticsearchService } from '@nestjs/elasticsearch';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma';
import { randomUUID } from 'crypto';
import { STORAGE_SERVICE } from '../storage';
import type { IStorageService } from '../storage';
import * as fs from 'fs';
// @ts-ignore
import { DATA_VOLUME_ESTIMATES, getPerformanceBasedSize, OVERVIEW_SIZE_CONFIG, SizeConfig } from 'src/overview/overview.config';

interface SearchResponse<T> {
  hits: {
    total: number;
    hits: Array<{
      _source: T;
    }>;
  };
}

// Map of model names to their corresponding Prisma model names
const MODEL_MAP = {
  event: 'eventCapture',
  profile: 'profile',
  camera: 'cameraDetail',
  video: 'videoDetail',
  user: 'safetyMember',
  client: 'client',
  location: 'location',
  category: 'category',
  subcategory: 'subcategory',
  dataset: 'dataset',
  image: 'image',
  recording: 'recording',
  remark: 'remark',
  annotation: 'annotation',
  label: 'label',
  work_slot: 'workSlot',
  workforce_analytic: 'workforceAnalytic',
  pre_event: 'preEventCapture',
};



@Injectable()
export class ElasticService {
  constructor(
    private readonly elasticsearchService: ElasticsearchService,
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
    @Inject(STORAGE_SERVICE)
    private readonly storageService: IStorageService,
  ) { }
  private peakStore = new Map<string, { peak: number; timestamp: string | null }>();
  private peakStoreLastDay: string | null = null;

  /** Resets peakStore when a new day starts (at midnight). */
  private resetPeakStoreIfNewDay() {
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    if (this.peakStoreLastDay !== null && this.peakStoreLastDay !== today) {
      this.peakStore.clear();
    }
    this.peakStoreLastDay = today;
  }

  // Get default index from configuration
  private getDefaultIndex(): string {
    return (
      this.configService.get<string>('elasticsearch.index') || 'default_index'
    );
  }

  // Index a single document
  async indexDocument(document: any, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    return this.elasticsearchService.index({
      index: targetIndex,
      document,
      id: document.id
    });
  }

  // Batch upload documents
  async bulkUpload(documents: any[], index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    const body = documents.flatMap((doc) => [
      { index: { _index: targetIndex, _id: doc.id } },
      doc,
    ]);

    return this.elasticsearchService.bulk({ body });
  }

  // Enhanced bulk upload with chunking and error handling
  async bulkUploadOptimized(documents: any[], index?: string, chunkSize: number = 1000) {
    const targetIndex = index || this.getDefaultIndex();
    const results = [];
    const errors = [];

    // Handle empty documents array
    if (!documents || documents.length === 0) {
      console.warn('No documents to upload');
      return {
        totalProcessed: 0,
        totalSuccess: 0,
        totalErrors: 0,
        results: [],
        errors: []
      };
    }

    // OPTIMIZATION: Use smaller chunks for better performance
    const optimizedChunkSize = Math.min(chunkSize, 500);
    console.log(`Bulk uploading ${documents.length} documents in chunks of ${optimizedChunkSize}`);

    // Split documents into chunks
    for (let i = 0; i < documents.length; i += optimizedChunkSize) {
      const chunk = documents.slice(i, i + optimizedChunkSize);
      const body = chunk.flatMap((doc) => [
        { index: { _index: targetIndex, _id: doc.id } },
        doc,
      ]);

      try {
        const result = await this.elasticsearchService.bulk({
          body,
          refresh: 'wait_for' // Ensure data is searchable immediately
        });

        // Check for errors in the bulk response
        if (result.errors) {
          const failedItems = result.items
            .map((item, index) => ({ item, originalIndex: index }))
            .filter(({ item }) => item.index?.error);

          failedItems.forEach(({ item, originalIndex }) => {
            errors.push({
              document: chunk[originalIndex],
              error: item.index.error,
              index: originalIndex + i
            });
          });

          console.warn(`Bulk upload chunk ${Math.floor(i / optimizedChunkSize) + 1} had ${failedItems.length} errors`);
        }

        results.push({
          chunk: Math.floor(i / optimizedChunkSize) + 1,
          totalChunks: Math.ceil(documents.length / optimizedChunkSize),
          processed: chunk.length,
          success: chunk.length - (result.errors ? result.items.filter(item => item.index?.error).length : 0),
          errors: result.errors ? result.items.filter(item => item.index?.error).length : 0
        });

      } catch (error) {
        console.error(`Bulk upload chunk ${Math.floor(i / optimizedChunkSize) + 1} failed:`, error.message);
        errors.push({
          chunk: Math.floor(i / optimizedChunkSize) + 1,
          error: error.message,
          documents: chunk
        });
      }
    }

    const totalSuccess = documents.length - errors.length;
    console.log(`Bulk upload completed: ${totalSuccess}/${documents.length} documents uploaded successfully`);

    return {
      totalProcessed: documents.length,
      totalSuccess,
      totalErrors: errors.length,
      results,
      errors: errors.length > 0 ? errors : undefined
    };
  }

  // Search documents
  async search(query: string, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    const { hits } = await this.elasticsearchService.search<
      SearchResponse<any>
    >({
      index: targetIndex,
      query: {
        multi_match: {
          query
        },
      },
    });

    console.log('hits.hits.map((hit) => hit._source)', hits.hits.map((hit) => hit._source));
    return hits.hits.map((hit) => hit._source);
  }

  // Delete a document
  async deleteDocument(id: string, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    return this.elasticsearchService.delete({
      index: targetIndex,
      id,
    });
  }

  // Delete documents by query
  async deleteByQuery(query: any, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    return this.elasticsearchService.deleteByQuery({
      index: targetIndex,
      body: {
        query,
      },
    } as any);
  }

  // Update a document
  async updateDocument(id: string, document: any, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    return this.elasticsearchService.update({
      index: targetIndex,
      id,
      doc: document,
    });
  }

  async updateDocumentByScript(id: any, script: any, index?: string) {
    const targetIndex = index || this.getDefaultIndex();

    // First check if the document exists
    const documentExists = await this.documentExists(id, targetIndex);
    if (!documentExists) {
      throw new Error(`Document with ID ${id} does not exist in index ${targetIndex}`);
    }

    return this.elasticsearchService.update({
      index: targetIndex,
      id,
      script: script
    });
  }

  // Upsert document by script (update if exists, create if not)
  async upsertDocumentByScript(id: any, script: any, document: any, index?: string) {
    const targetIndex = index || this.getDefaultIndex();

    try {
      // Try to update first
      return await this.elasticsearchService.update({
        index: targetIndex,
        id,
        script: script
      });
    } catch (error) {
      // If document doesn't exist, create it
      if (error.message.includes('document_missing_exception') || error.message.includes('document missing')) {
        console.log(`Document ${id} not found, creating new document`);
        return await this.elasticsearchService.index({
          index: targetIndex,
          id,
          document: {
            ...document,
            // Apply the script logic to the initial document
            ...this.applyScriptToDocument(document, script)
          }
        });
      }
      throw error;
    }
  }

  // Helper method to apply script logic to a document
  private applyScriptToDocument(document: any, script: any): any {
    if (script.source && script.params) {
      // This is a simplified version - in practice, you might want to use a proper script engine
      // For now, we'll handle the common case of adding to an array
      const source = script.source;
      const params = script.params;

      if (source.includes('client_remarks') && source.includes('add')) {
        if (!document.client_remarks) {
          document.client_remarks = [];
        }
        if (params.client_remarks) {
          document.client_remarks.push(params.client_remarks);
        }
      }
    }
    return document;
  }

  // Check if a document exists
  async documentExists(id: string, index?: string): Promise<boolean> {
    const targetIndex = index || this.getDefaultIndex();
    try {
      const result = await this.elasticsearchService.exists({
        index: targetIndex,
        id
      });
      return result;
    } catch (error) {
      console.error(`Error checking if document exists: ${error.message}`);
      return false;
    }
  }

  // Get a document by ID
  async getDocument(id: string, index?: string) {
    const targetIndex = index || this.getDefaultIndex();
    try {
      const result = await this.elasticsearchService.get({
        index: targetIndex,
        id
      });
      return result;
    } catch (error) {
      console.error(`Error getting document: ${error.message}`);
      return null;
    }
  }

  // Check if an index exists
  async indexExists(index: string): Promise<boolean> {
    return this.elasticsearchService.indices.exists({ index });
  }

  // Test Elasticsearch connection and get cluster info
  async testConnection() {
    try {
      const info = await this.elasticsearchService.info();
      return {
        status: 'connected',
        info: info,
        version: info.version?.number
      };
    } catch (error) {
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  // Create a simple index without mappings (for testing)
  async createSimpleIndex(index: string) {
    const indexExists = await this.indexExists(index);

    if (!indexExists) {
      try {
        const result = await this.elasticsearchService.indices.create({
          index,
        });

        console.log(`Simple index '${index}' created successfully:`, result);
        return result;
      } catch (error) {
        console.error(`Failed to create simple index '${index}':`, error);
        throw error;
      }
    } else {
      console.log(`Index '${index}' already exists`);
      return { message: 'Index already exists' };
    }
  }

  // Create an index with mappings
  async createIndex(index: string, mappings: any) {
    const indexExists = await this.indexExists(index);

    if (!indexExists) {
      // Clean and validate mappings
      const cleanMappings = this.cleanMappings(mappings);

      console.log(`Creating index '${index}' with mappings:`, JSON.stringify(cleanMappings, null, 2));

      try {
        const result = await this.elasticsearchService.indices.create({
          index,
          mappings: {
            properties: cleanMappings,
          },
        });

        console.log(`Index '${index}' created successfully:`, result);
        return result;
      } catch (error) {
        console.error(`Failed to create index '${index}':`, error);
        console.error('Error details:', {
          message: error.message,
          meta: error.meta,
          body: error.body
        });
        throw error;
      }
    }
  }

  // Clean and validate mappings to ensure they have proper type definitions
  private cleanMappings(mappings: any): Record<string, any> {
    if (!mappings || typeof mappings !== 'object') {
      return {};
    }

    const cleanMappings: Record<string, any> = {};

    for (const [fieldName, fieldConfig] of Object.entries(mappings)) {
      // Skip any fields that don't have proper type definitions
      if (typeof fieldConfig !== 'object' || fieldConfig === null) {
        console.warn(`Skipping field '${fieldName}' - invalid field configuration`);
        continue;
      }

      // Ensure the field has a type
      if (!(fieldConfig as any).type) {
        console.warn(`Skipping field '${fieldName}' - no type specified`);
        continue;
      }

      // Validate that the type is a string
      if (typeof (fieldConfig as any).type !== 'string') {
        console.warn(`Skipping field '${fieldName}' - type must be a string`);
        continue;
      }

      // Copy the field configuration
      cleanMappings[fieldName] = { ...fieldConfig };

      // Handle nested properties if they exist
      if ((fieldConfig as any).properties && typeof (fieldConfig as any).properties === 'object') {
        cleanMappings[fieldName].properties = this.cleanMappings((fieldConfig as any).properties);
      }
    }

    return cleanMappings;
  }

  // Delete an index
  async deleteIndex(index: string) {
    const indexExists = await this.indexExists(index);

    if (indexExists) {
      return this.elasticsearchService.indices.delete({ index });
    }
    return null;
  }

  // Retrieve mappings for a specific index
  async getIndexMappings(index: string) {
    return this.elasticsearchService.indices.getMapping({ index });
  }

  async getIndexStats(index: string) {
    try {
      const stats = await this.elasticsearchService.indices.stats({ index });
      return stats.indices[index];
    } catch (error) {
      console.error(`Error getting index stats for ${index}:`, error);
      return null;
    }
  }

  // Perform a generic query
  async query(body: any, index?: string) {
    console.log("body is", JSON.stringify(body, null, 2));
    const targetIndex = index || this.getDefaultIndex();

    // Save query and response to JSON files with timestamp
    // const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    // const fs = require('fs');
    // const path = require('path');
    // const queryDir = path.join(process.cwd(), 'queries', targetIndex);

    // Create queries directory if it doesn't exist
    // if (!fs.existsSync(queryDir)) {
    //   fs.mkdirSync(queryDir, { recursive: true });
    // }

    // // Save query
    // const queryFile = path.join(queryDir, `query_${timestamp}.json`);
    // fs.writeFileSync(queryFile, JSON.stringify(body, null, 2));

    // Execute query
    const res = await this.elasticsearchService.search({ index: targetIndex, body });

    // Save response
    // const responseFile = path.join(queryDir, `response_${timestamp}.json`);
    // fs.writeFileSync(responseFile, JSON.stringify(res, null, 2));

    return res;
  }

  // Delete all indices
  // async deleteAllIndices() {
  //   return this.elasticsearchService.indices.delete({
  //     index: '*', // Deletes all indices
  //   });
  // }

  // Delete all indices
  async deleteAllIndices() {
    // Get all indices
    const indices = await this.elasticsearchService.cat.indices({
      format: 'json',
    });

    // Extract the index names from the response
    const indexNames = indices.map((index) => index.index);

    if (indexNames?.length > 0) {
      // Delete each index
      await Promise.all(
        indexNames.map((index) =>
          this.elasticsearchService.indices.delete({ index }),
        ),
      );
    }
    return { message: 'All indices have been deleted' };
  }

  // Retrieve all mapping fields for a specific index
  async getMappingFields(index?: string) {
    const targetIndex = index || this.getDefaultIndex();

    const mappings = await this.elasticsearchService.indices.getMapping({
      index: targetIndex,
    });

    const indexMappings = mappings[targetIndex]?.mappings?.properties || {};

    return indexMappings;

    // Recursively extract fields
    const extractFields = (properties: any, prefix = ''): string[] => {
      return Object.entries(properties).flatMap(([field, value]) => {
        if (value['properties']) {
          // If the field has nested properties, recursively extract them
          return extractFields(value['properties'], `${prefix}${field}.`);
        }
        // Return the field name with its prefix
        return `${prefix}${field}`;
      });
    };

    return extractFields(indexMappings);
  }






  // --------------------##############----------------
  // doing by suraj

  getAggregationSize = (
    aggType: keyof SizeConfig['BASE_SIZES'],
    frequency: string,
    estimatedVolume?: number
  ): number => {
    const baseSize = OVERVIEW_SIZE_CONFIG.BASE_SIZES[aggType];
    return getPerformanceBasedSize(baseSize, frequency, estimatedVolume);
  };

  applyDynamicAggSizes(aggs: any, frequency: string, estimatedVolume?: number) {
    if (!aggs) return;

    Object.keys(aggs).forEach(key => {
      const agg = aggs[key];

      // Top-level terms aggregation
      if (agg?.terms) {
        agg.terms.size = this.getAggregationSize("TERMS_AGGREGATION", frequency, estimatedVolume);
      }

      // Nested aggs recursion
      if (agg?.aggs) {
        this.applyDynamicAggSizes(agg.aggs, frequency, estimatedVolume);
      }
    });
  }


  // async getEventCounts(
  //   clientId: string,

  //   locationIds: string[],
  //   fromDate: string,
  //   toDate: string,
  //   eventClientRole?: string,

  // ) {
  //   const filters: any[] = [];


  //   // Client filter
  //   // if (eventClientRole === "VIEWER") {
  //   //   filters.push({
  //   //     term: {
  //   //       "pre_event_capture.camera_detail.viewer_client_id.keyword": clientId,
  //   //     },
  //   //   });
  //   // } else {
  //   filters.push({
  //     term: {
  //       "pre_event_capture.camera_detail.admin_client_id.keyword": clientId,
  //     },
  //   });

  //   if (locationIds && locationIds.length > 0) {
  //     filters.push({
  //       terms: {
  //         "pre_event_capture.camera_detail.location.id.keyword": locationIds,
  //       },
  //     });
  //   }
  //   filters.push({
  //     term: { "status.keyword": "COMPLETED" }
  //   });

  //     // ✅ Date range filter
  // if (fromDate && toDate) {
  //   filters.push({
  //     range: {
  //       capture_time: {
  //         gte: fromDate, // start date
  //         lte: toDate,   // end date

  //       }
  //     }
  //   });
  // }

  // console.log("filters are", filters);

  //   // ✅ Call Elasticsearch and capture result
  //   const result = await this.elasticsearchService.search({
  //     "index": "events",
  //     "size": 0,
  //     "query": {
  //       "bool": {
  //         "filter": filters,
  //         "minimum_should_match": 0
  //       }
  //     },
  //     "aggs": {
  //       "annotations_nested": {
  //         "nested": {
  //           "path": "annotations"
  //         },
  //         "aggs": {
  //           "rectangle_labels": {
  //             "terms": {
  //               "field": "annotations.value.rectanglelabels.keyword",
  //               "size": 10000
  //             }
  //           }
  //         }
  //       }
  //     }
  //   })




  //   console.log(" count result is ", result)
  //   return result
  // }

  async getEventCounts(
    clientId: string,
    location_id: string[],
    fromDate: string,
    toDate: string,
    eventClientRole?: string,
  ) {
    // ✅ Mandatory checks
    if (!location_id || location_id.length === 0) {
      throw new Error("Location IDs are required");
    }
    if (!fromDate || !toDate) {
      throw new Error("Both fromDate and toDate are required");
    }

    const filters: any[] = [];

    // Client filter
    filters.push({
      term: {
        "pre_event_capture.camera_detail.admin_client_id.keyword": clientId,
      },
    });

    // Location filter (mandatory, already checked)
    filters.push({
      terms: {
        "pre_event_capture.camera_detail.location.id.keyword": location_id,
      },
    });

    // Status filter
    filters.push({
      term: { "status.keyword": "COMPLETED" }
    });

    // Date range filter (mandatory, already checked)
    filters.push({
      range: {
        capture_time: {
          gte: fromDate,
          lte: toDate,

        }
      }
    });

    console.log("filters are", filters);

    // Elasticsearch query
    const result = await this.elasticsearchService.search({
      index: "events",
      size: 0,
      query: {
        bool: {
          filter: filters,
          minimum_should_match: 0
        }
      },
      aggs: {
        annotations_nested: {
          nested: { path: "annotations" },
          aggs: {
            rectangle_labels: {
              terms: {
                field: "annotations.value.rectanglelabels.keyword",
                size: 10000
              }
            }
          }
        }
      }
    });

    console.log("count result is", result);
    return result;
  }


  async getAnalyticsClasess(
    clientId: string,
    locationIds: string[],
    fromDate: string,
    toDate: string,
  ) {
    try {
      const baseFilters: any[] = [];

      // Date filter
      if (fromDate && toDate) {
        baseFilters.push({
          range: {
            capture_time: {
              gte: fromDate,
              lte: toDate,
            },
          },
        });
      }

      // Client filter
      baseFilters.push({
        term: { "camera_detail.admin_client_id.keyword": clientId },
      });

      // Location filter
      if (locationIds && locationIds.length > 0) {
        baseFilters.push({
          terms: { "camera_detail.location_id.keyword": locationIds },
        });
      }

      // ✅ Query exactly like Postman body
      const result = await this.elasticsearchService.search({
        index: "analytics",
        body: {
          size: 0,
          query: {
            bool: {
              filter: baseFilters,
            },
          },
          aggs: {
            unique_classes: {
              terms: {
                field: "class_name.keyword",
                size: 1000,
              },
              aggs: {
                class_label: {
                  top_hits: {
                    size: 1,
                    _source: ["class_name"],
                  },
                },
              },
            },
          },
        },
      } as any);

      return result;
    } catch (error: any) {
      console.error("Error fetching filtered classes:", error);
      return {
        error,
      };
    }
  }








  // ----------------Event Chart Section---------------------

  // ------------Event ParsedQuery section-------------------

  // async eventParsedQuery(filter: any, parsedQuery: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: {
  //       locations: eventLocations,
  //       client_role: eventClientRole,
  //       client_id: eventClientAdminId
  //     }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

  //   if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
  //     parsedQuery.query.bool.filter.forEach(filterItem => {
  //       if (filterItem.range?.capture_time) {
  //         filterItem.range.capture_time.gte = from;
  //         filterItem.range.capture_time.lte = to;
  //       }
  //       if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
  //         filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
  //       }
  //     });
  //   }
  //   // viewer
  //   // if (eventClientRole === "VIEWER") {
  //   //   parsedQuery.query.bool.filter.push({
  //   //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   //   });
  //   // } else {
  //   parsedQuery.query.bool.filter.push({
  //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   });


  //   // if status is completed then 
  //   parsedQuery.query.bool.filter.push({
  //     term: { "status.keyword": "COMPLETED" }
  //   });

  //   // ✅ Apply dynamic size to aggs before returning
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];
  //   if (parsedQuery.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
  //   }

  //   return parsedQuery;
  // }
  //  async eventWiseCountParsedQuery(filter: any, parsedQuery: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: {
  //       locations: eventLocations,
  //       client_role: eventClientRole,
  //       client_id: eventClientAdminId
  //     }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

  //   if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
  //     parsedQuery.query.bool.filter.forEach(filterItem => {
  //       if (filterItem.range?.capture_time) {
  //         filterItem.range.capture_time.gte = from;
  //         filterItem.range.capture_time.lte = to;
  //       }
  //       if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
  //         filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
  //       }
  //     });
  //   }
  //   // viewer
  //   // if (eventClientRole === "VIEWER") {
  //   //   parsedQuery.query.bool.filter.push({
  //   //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   //   });
  //   // } else {
  //   parsedQuery.query.bool.filter.push({
  //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   });


  //   // if status is completed then 
  //   parsedQuery.query.bool.filter.push({
  //     term: { "status.keyword": "COMPLETED" }
  //   });

  //   // ✅ Apply dynamic size to aggs before returning
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];
  //   if (parsedQuery.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
  //   }

  //   return parsedQuery;
  // }
  async eventWiseCountParsedQuery(filter: any, parsedQuery: any) {
    const {
      filter: timeFilterArray,
      event: { locations: eventLocations, client_role: eventClientRole, client_id: eventClientAdminId, Slots: eventSlot, Events, Status: eventStatus }
    } = filter;

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // Update range and location filters
    if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
      parsedQuery.query.bool.filter.forEach(filterItem => {
        if (filterItem.range?.capture_time) {
          filterItem.range.capture_time.gte = from;
          filterItem.range.capture_time.lte = to;
        }
        if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
          filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
        }
      });
    }

    // Client role filter

    parsedQuery.query.bool.filter.push({
      term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
    });

    //   // if status is completed then 
    parsedQuery.query.bool.filter.push({
      term: { "status.keyword": "COMPLETED" }
    });

    // Status filter
    if (eventStatus) {
      parsedQuery.query.bool.filter.push({
        term: { "resolution_status.keyword": eventStatus }
      });
    }

    // Slot filter using script
    if (eventSlot) {
      let scriptSource = "";
      if (eventSlot === "Morning") {
        scriptSource = "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11";
      } else if (eventSlot === "Evening") {
        scriptSource = "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19";
      } else if (eventSlot === "Night") {
        scriptSource = "doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3";
      }

      parsedQuery.query.bool.filter.push({
        script: { script: { source: scriptSource } }
      });
    }

    // Event label filter
    if (Events && Events.length > 0 && parsedQuery.aggs?.annotations_nested?.aggs?.rectangle_labels?.terms) {
      parsedQuery.aggs.annotations_nested.aggs.rectangle_labels.terms.include = Events;
    }

    // ✅ Apply dynamic aggregation sizes
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];
    if (parsedQuery.aggs) {
      this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
    }

    return parsedQuery;
  }

  async eventSlotWiseCountsParsedQuery(filter: any, parsedQuery: any) {
    const {
      filter: timeFilterArray,
      event: { locations: eventLocations, client_id: eventClientAdminId, Slots: eventSlot, Events, Status: eventStatus }
    } = filter;

    // Debug: Log location IDs before processing
    console.log(`[eventSlotWiseCountsParsedQuery] Total location IDs: ${eventLocations?.length || 0}`);
    if (eventLocations && eventLocations.length > 0) {
      console.log(`[eventSlotWiseCountsParsedQuery] First location ID: ${eventLocations[0]}`);
      console.log(`[eventSlotWiseCountsParsedQuery] Last location ID: ${eventLocations[eventLocations.length - 1]}`);
      if (eventLocations.length > 100) {
        console.log(`[eventSlotWiseCountsParsedQuery] WARNING: More than 100 location IDs (${eventLocations.length})`);
      }
    }

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

    // Ensure filters array exists
    parsedQuery.body.query.bool.filter = parsedQuery.body.query.bool.filter || [];

    // Update range and location filters
    let locationFilterFound = false;
    parsedQuery.body.query.bool.filter.forEach(filterItem => {
      if (filterItem.range?.capture_time) {
        filterItem.range.capture_time.gte = from;
        filterItem.range.capture_time.lte = to;
      }
      if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
        console.log(`[eventSlotWiseCountsParsedQuery] Found existing location filter, updating with ${eventLocations?.length || 0} IDs`);
        filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
        locationFilterFound = true;
        // Debug: Log the actual array being set
        console.log(`[eventSlotWiseCountsParsedQuery] Location IDs array length in filter: ${filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"].length}`);
      }
    });

    // If no location filter was found in existing filters, add it
    if (!locationFilterFound && eventLocations && eventLocations.length > 0) {
      console.log(`[eventSlotWiseCountsParsedQuery] No existing location filter found, adding new one with ${eventLocations.length} IDs`);
      parsedQuery.body.query.bool.filter.push({
        terms: {
          "pre_event_capture.camera_detail.location.id.keyword": eventLocations
        }
      });
    }

    // Always add admin client filter
    parsedQuery.body.query.bool.filter.push({
      term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
    });

    // Always add completed status
    parsedQuery.body.query.bool.filter.push({
      term: { "status.keyword": "COMPLETED" }
    });

    // Add dynamic eventStatus filter if provided
    if (eventStatus) {
      parsedQuery.body.query.bool.filter.push({
        term: { "resolution_status.keyword": eventStatus }
      });
    }

    // Prepare slots to use
    const originalAggs = parsedQuery.body.aggs || {};
    const newAggs: any = {};
    let slotsToUse: string[] = [];

    if (!eventSlot) {
      // No eventSlot → use all 3 slots
      slotsToUse = ["shift_12am_8am", "shift_8am_4pm", "shift_4pm_12am"];
    } else {
      // Use only the selected eventSlot
      if (eventSlot === "Morning") slotsToUse = ["shift_8am_4pm"];
      else if (eventSlot === "Evening") slotsToUse = ["shift_4pm_12am"];
      else if (eventSlot === "Night") slotsToUse = ["shift_12am_8am"];
    }

    // Copy only required slots and apply dynamic size / Event labels
    slotsToUse.forEach(slot => {
      if (originalAggs[slot]) {
        newAggs[slot] = originalAggs[slot];

        const labelsAgg = newAggs[slot]?.aggs?.annotations_nested?.aggs?.labels;
        if (labelsAgg && labelsAgg.terms) {
          // Correctly set size inside 'terms'
          labelsAgg.terms.size = this.getAggregationSize("NESTED_AGGREGATION", frequency, estimatedVolume);

          if (Events && Events.length > 0) {
            labelsAgg.terms.include = Events;
          }
        }
      }
    });


    // Replace parsedQuery body aggs with newAggs
    parsedQuery.body.aggs = newAggs;
    console.log("parsedQuery for slot wise counts====>", parsedQuery);
    return parsedQuery;
  }

  // async eventAnalysisParsedQuery(filter: any, parsedQuery: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: {
  //       group: eventGroup,
  //       Slot: eventSlot,
  //       Event,
  //       Status: eventStatus,
  //       camera_details: eventCameraDetails,
  //       locations: eventLocations,
  //       client_role: eventClientRole,
  //       client_id: eventClientAdminId
  //     },
  //     analytic: {
  //       Slot: analyticSlot,
  //       Classes: analyticClasses,
  //       camera_details: analyticCameraDetails,
  //       locations: analyticLocations
  //     }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

  //   // frequency & estimated volume for dynamic agg size
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

  //   // Safely update the nested filter values
  //   if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
  //     parsedQuery.query.bool.filter.forEach(filterItem => {
  //       if (filterItem.range?.capture_time) {
  //         // Update gte & lte
  //         filterItem.range.capture_time.gte = from;
  //         filterItem.range.capture_time.lte = to;
  //       }
  //       if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
  //         // Update eventLocations
  //         filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
  //       }
  //     });
  //   }

  //     parsedQuery.query.bool.filter.push({
  //       term: {
  //         "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId,
  //       },
  //     });
  //   // }

  //   // if status is completed then 
  //   parsedQuery.query.bool.filter.push({
  //     term: { "status.keyword": "COMPLETED" }
  //   });

  //   // ✅ Dynamic aggregation size injection if exists
  //   if (parsedQuery?.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
  //   } else if (parsedQuery?.body?.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.body.aggs, frequency, estimatedVolume);
  //   }

  //   return parsedQuery;
  // }
  async eventAnalysisParsedQuery(filter: any, parsedQuery: any) {
    const {
      filter: timeFilterArray,
      event: {
        group: eventGroup,
        Slots: eventSlot,
        Events,
        Status: eventStatus,
        camera_details: eventCameraDetails,
        locations: eventLocations,
        client_role: eventClientRole,
        client_id: eventClientAdminId,
      },
      analytic: {
        Slots: analyticSlot,
        Classes: analyticClasses,
        camera_details: analyticCameraDetails,
        locations: analyticLocations,
      },
    } = filter;

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // frequency & estimated volume for dynamic agg size
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

    // 🟢 Handle both parsedQuery.query and parsedQuery.body.query structures
    const queryObj = parsedQuery?.body?.query || parsedQuery?.query;

    // 🟢 Base filters injection
    if (queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.forEach((filterItem) => {
        if (filterItem.range?.capture_time) {
          filterItem.range.capture_time.gte = from;
          filterItem.range.capture_time.lte = to;
        }
        if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
          filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations || [];
        }
      });
    }

    // 🟢 Always ensure client_id is applied
    if (queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.push({
        term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId },
      });
    }

    // 🟢 If status filter is present
    if (eventStatus && queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.push({
        term: { "resolution_status.keyword": eventStatus },
      });
    }

    // 🟢 Always add status COMPLETED filter
    if (queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.push({
        term: { "status.keyword": "COMPLETED" },
      });
    }

    // 🟢 Time-slot handling
    if (eventSlot && queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      if (eventSlot === "Morning") {
        queryObj.bool.filter.push({
          script: {
            script: {
              source:
                "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11",
            },
          },
        });
      } else if (eventSlot === "Evening") {
        queryObj.bool.filter.push({
          script: {
            script: {
              source:
                "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19",
            },
          },
        });
      } else if (eventSlot === "Night") {
        queryObj.bool.filter.push({
          script: {
            script: {
              source:
                "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)",
            },
          },
        });
      }
    }

    // 🟢 Dynamic Aggregations
    if (parsedQuery?.aggs?.events_over_time) {
      // agar already events_over_time aggregation hai
      if (parsedQuery.aggs.events_over_time.aggs?.annotations_nested?.aggs?.label_counts?.terms) {
        parsedQuery.aggs.events_over_time.aggs.annotations_nested.aggs.label_counts.terms.include =
          Events && Events.length > 0 ? Events : undefined;
        parsedQuery.aggs.events_over_time.aggs.annotations_nested.aggs.label_counts.terms.size =
          this.getAggregationSize("NESTED_AGGREGATION", frequency, estimatedVolume);
      }
    } else if (parsedQuery?.aggs) {
      this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
    } else if (parsedQuery?.body?.aggs) {
      this.applyDynamicAggSizes(parsedQuery.body.aggs, frequency, estimatedVolume);
    }

    return parsedQuery;
  }

  // async eventLocationsParsedQuery(filter: any, parsedQuery: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: {
  //       locations: eventLocations,
  //       client_role: eventClientRole,
  //       client_id: eventClientAdminId
  //     }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

  //   if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
  //     parsedQuery.query.bool.filter.forEach(filterItem => {
  //       if (filterItem.range?.capture_time) {
  //         filterItem.range.capture_time.gte = from;
  //         filterItem.range.capture_time.lte = to;
  //       }
  //       if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
  //         filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
  //       }
  //     });
  //   }
  //   // viewer
  //   // if (eventClientRole === "VIEWER") {
  //   //   parsedQuery.query.bool.filter.push({
  //   //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   //   });
  //   // } else {
  //   parsedQuery.query.bool.filter.push({
  //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   });


  //   // if status is completed then 
  //   parsedQuery.query.bool.filter.push({
  //     term: { "status.keyword": "COMPLETED" }
  //   });

  //   // ✅ Apply dynamic size to aggs before returning
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];
  //   if (parsedQuery.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
  //   }

  //   return parsedQuery;
  // }
  async eventLocationsParsedQuery(filter: any, parsedQuery: any) {
    const {
      filter: timeFilterArray,
      event: {
        Slots: eventSlot,
        Events,
        Status: eventStatus,
        locations: eventLocations,
        client_role: eventClientRole,
        client_id: eventClientAdminId
      }
    } = filter;

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

    // 🟢 Handle both parsedQuery.query and parsedQuery.body.query structures
    const queryObj = parsedQuery?.body?.query || parsedQuery?.query;

    // 🟢 Update existing filters for capture_time and locations
    if (queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.forEach(filterItem => {
        if (filterItem.range?.capture_time) {
          filterItem.range.capture_time.gte = from;
          filterItem.range.capture_time.lte = to;
        }
        if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
          filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations || [];
        }
      });
    }

    // 🟢 Client ID filter
    if (queryObj?.bool?.filter && Array.isArray(queryObj.bool.filter)) {
      queryObj.bool.filter.push({
        term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
      });

      // 🟢 Status filter
      if (eventStatus) {
        queryObj.bool.filter.push({
          term: { "resolution_status.keyword": eventStatus }
        });
      } else {
        // Old version me status completed by default
        queryObj.bool.filter.push({
          term: { "status.keyword": "COMPLETED" }
        });
      }

      // 🟢 Slot filter (Morning / Evening / Night)
      if (eventSlot) {
        let scriptSource = "";
        switch (eventSlot) {
          case "Morning":
            scriptSource = "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11";
            break;
          case "Evening":
            scriptSource = "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19";
            break;
          case "Night":
            scriptSource = "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)";
            break;
        }
        if (scriptSource) {
          queryObj.bool.filter.push({
            script: { script: { source: scriptSource } }
          });
        }
      }
    }

    // 🟢 Dynamic aggregation sizes
    if (parsedQuery?.aggs?.cameras?.aggs?.annotations_nested?.aggs?.label_counts?.terms) {
      parsedQuery.aggs.cameras.aggs.annotations_nested.aggs.label_counts.terms.include =
        Events && Events.length > 0 ? Events : undefined;
      parsedQuery.aggs.cameras.aggs.annotations_nested.aggs.label_counts.terms.size =
        this.getAggregationSize("NESTED_AGGREGATION", frequency, estimatedVolume);
    } else if (parsedQuery.aggs) {
      this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
    }

    return parsedQuery;
  }

  // async eventLocationsParsedQuery(filter: any, parsedQuery: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: {
  //       Slot: eventSlot,
  //       Event,
  //       Status: eventStatus,
  //       locations: eventLocations,
  //       client_role: eventClientRole,
  //       client_id: eventClientAdminId
  //     }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

  //   // 🟢 Base filters
  //   if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
  //     parsedQuery.query.bool.filter.forEach(filterItem => {
  //       if (filterItem.range?.capture_time) {
  //         filterItem.range.capture_time.gte = from;
  //         filterItem.range.capture_time.lte = to;
  //       }
  //       if (filterItem.terms?.["pre_event_capture.camera_detail.location.id.keyword"]) {
  //         filterItem.terms["pre_event_capture.camera_detail.location.id.keyword"] = eventLocations;
  //       }
  //     });
  //   }

  //   // 🟢 Client ID filter
  //   parsedQuery.query.bool.filter.push({
  //     term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId }
  //   });

  //   if (eventStatus) {
  //     parsedQuery.query.bool.filter.push({
  //       term: { "resolution_status.keyword": eventStatus }
  //     });
  //   }
  //   // 🟢 Status filter
  //   if (eventStatus) {
  //     parsedQuery.query.bool.filter.push({
  //       term: { "resolution_status.keyword": eventStatus }
  //     });
  //   }

  //   // 🟢 Slot filter (switch-case for readability)
  //   if (eventSlot) {
  //     let scriptSource = "";
  //     switch (eventSlot) {
  //       case "Morning":
  //         scriptSource = "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11";
  //         break;
  //       case "Evening":
  //         scriptSource = "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19";
  //         break;
  //       case "Night":
  //         scriptSource = "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)";
  //         break;
  //     }
  //     if (scriptSource) {
  //       parsedQuery.query.bool.filter.push({
  //         script: { script: { source: scriptSource } }
  //       });
  //     }
  //   }

  //   // 🟢 Dynamic aggregation sizes
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

  //   if (parsedQuery?.aggs?.cameras?.aggs?.annotations_nested?.aggs?.label_counts?.terms) {
  //     parsedQuery.aggs.cameras.aggs.annotations_nested.aggs.label_counts.terms.include =
  //       Event.length > 0 ? Event : undefined;
  //     parsedQuery.aggs.cameras.aggs.annotations_nested.aggs.label_counts.terms.size =
  //       this.getAggregationSize("NESTED_AGGREGATION", frequency, estimatedVolume);
  //   } else if (parsedQuery.aggs) {
  //     this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
  //   }

  //   return parsedQuery;
  // }


  // -----------Event Data Section-----------------
  async getEventWiseCounts(filter: any, parsedQuery: any, yLabel: any) {
    // Generate the Elasticsearch query
    try {
      let NewQuery = await this.eventWiseCountParsedQuery(filter, parsedQuery);
      // Execute the search
      const response = await this.elasticsearchService.search(NewQuery);
      return response;
    } catch (error) {
      console.error("Elasticsearch search failed:", error);
      return;
    }

  }

  // async getEventWiseCounts(filter: any, parsedQuery: any, yLabel: any) {
  //   const {
  //     filter: timeFilterArray,
  //     event: { group: eventGroup, Slot: eventSlot, Event, Status: eventStatus, locations: eventLocations, client_role: eventClientRole, client_id: eventClientAdminId }
  //   } = filter;

  //   const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};
  //   const frequency = filter?.frequency || "1d";
  //   const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];

  //   let response: any;
  //   let NewQuery = await this.eventWiseCountParsedQuery(filter, parsedQuery);

  //   if (eventGroup[0] === "events" && !eventSlot && Event.length <= 0 && !eventStatus) {
  //     // ✅ adjust existing query’s aggs before sending
  //     this.applyDynamicAggSizes(NewQuery.aggs, frequency, estimatedVolume);
  //     response = await this.elasticsearchService.search(NewQuery);
  //   } else if (eventGroup[0] === "events" && (eventSlot || Event.length > 0 || eventStatus)) {
  //     const filters: any[] = [
  //       { range: { capture_time: { gte: from, lte: to } } },
  //       { terms: { "pre_event_capture.camera_detail.location.id.keyword": eventLocations } }
  //     ];

  //     // if (eventClientRole === "VIEWER") {
  //     //   filters.push({ term: { "pre_event_capture.camera_detail.viewer_client_id.keyword": eventClientAdminId } });
  //     // } else {
  //     filters.push({ term: { "pre_event_capture.camera_detail.admin_client_id.keyword": eventClientAdminId } });


  //     if (eventStatus) filters.push({ term: { "resolution_status.keyword": eventStatus } as any });
  //     if (eventSlot === "Morning") {
  //       filters.push({
  //         script: { script: { source: "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11" } }
  //       });
  //     } else if (eventSlot === "Evening") {
  //       filters.push({
  //         script: { script: { source: "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19" } }
  //       });
  //     } else if (eventSlot === "Night") {
  //       filters.push({
  //         script: { script: { source: "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)" } }
  //       });
  //     }

  //     // … eventSlot time filter (your script blocks) …

  //     response = await this.elasticsearchService.search({
  //       index: "events",
  //       size: 0,
  //       query: { bool: { filter: filters, minimum_should_match: 0 } },
  //       aggs: {
  //         annotations_nested: {
  //           nested: { path: "annotations" },
  //           aggs: {
  //             rectangle_labels: {
  //               terms: {
  //                 field: "annotations.value.rectanglelabels.keyword",
  //                 include: Event.length > 0 ? Event : undefined,
  //                 size: this.getAggregationSize("NESTED_AGGREGATION", frequency, estimatedVolume) // ✅ dynamic size here
  //               }
  //             }
  //           }
  //         }
  //       }
  //     });
  //   }

  //   return response;
  // }
  async getSlotWiseCounts(filter: any, parsedQuery: any, yLabel: any) {
    try {
      let NewQuery = await this.eventSlotWiseCountsParsedQuery(filter, parsedQuery);
      console.log("NewQuery for slot wise counts====>", NewQuery);
      // Debug: Check the final query for location IDs
      const locationFilter = NewQuery.body?.query?.bool?.filter?.find((f: any) =>
        f.terms?.["pre_event_capture.camera_detail.location.id.keyword"]
      );
      if (locationFilter) {
        const locationIds = locationFilter.terms["pre_event_capture.camera_detail.location.id.keyword"];
        console.log(`[getSlotWiseCounts] Final query has ${locationIds?.length || 0} location IDs in terms filter`);
        if (locationIds && locationIds.length > 100) {
          console.log(`[getSlotWiseCounts] WARNING: Query has ${locationIds.length} location IDs, may hit Elasticsearch terms limit`);
        }
      }

      const result = await this.elasticsearchService.search(NewQuery);
      console.log("result for slot wise counts====>", result);

      return result;
    } catch (error) {
      console.error("Elasticsearch search failed:", error);
      if (error.message?.includes('max_terms_count') || error.message?.includes('terms')) {
        console.error(`[getSlotWiseCounts] Terms query limit error: ${error.message}`);
        console.error(`[getSlotWiseCounts] This usually means index.max_terms_count is set too low in Elasticsearch`);
      }
      return;
    }
  }



  async getEventAnalysis(filter: any, parsedQuery: any, yLabel: any) {
    try {
      let NewQuery = await this.eventAnalysisParsedQuery(filter, parsedQuery);
      return await this.elasticsearchService.search(NewQuery);
    } catch (error) {
      console.error("Elasticsearch search failed:", error);
      return;
    }
  }


  async getEventLocationsWise(filter: any, parsedQuery: any, yLabel: any) {
    try {
      // Parsed query ko modify karke old version jaisa filters and aggregations apply karenge
      const NewQuery = await this.eventLocationsParsedQuery(filter, parsedQuery);
      return await this.elasticsearchService.search(NewQuery);
    } catch (error) {
      console.error("Elasticsearch search failed:", error);
      return;
    }
  }


  // ----------------------Analytic Chart section---------------------------


  // -----------------Analytic  parsed Query section-------------------------


  // 
  async AnalyticEnteryExitsParsedQuery(filter: any, parsedQuery: any, yLabel: string) {
    const {
      filter: timeFilterArray,
      analytic: {
        Slots: analyticSlot,
        Classes: analyticClasses,
        locations: analyticLocations,
        client_role: analyticClientRole,
        admin_id: analyticClientAdminId
      }
    } = filter;

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // ✅ Update filters inside parsedQuery
    if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
      parsedQuery.query.bool.filter.forEach(filterItem => {
        if (filterItem.range?.capture_time) {
          filterItem.range.capture_time.gte = from;
          filterItem.range.capture_time.lte = to;
        }
        if (filterItem.terms?.["camera_detail.location_id.keyword"]) {
          filterItem.terms["camera_detail.location_id.keyword"] = analyticLocations;
        }
        if (filterItem.term?.["camera_detail.admin_client_id.keyword"] !== undefined) {
          filterItem.term["camera_detail.admin_client_id.keyword"] = analyticClientAdminId;
        }
      });
    }

    if (analyticClasses?.length > 0) {
      parsedQuery.query.bool.filter.push({
        terms: { "class_name.keyword": analyticClasses }
      });
    }

    if (analyticSlot) {
      let slotScript = "";
      if (analyticSlot === "Morning") {
        slotScript = "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11";
      } else if (analyticSlot === "Evening") {
        slotScript = "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19";
      } else if (analyticSlot === "Night") {
        slotScript = "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)";
      }

      if (slotScript) {
        parsedQuery.query.bool.filter.push({
          script: { script: { source: slotScript } }
        });
      }
    }

    // ✅ Inject aggregation logic (as you already do)
    let aggregation: any = {};
    switch (yLabel) {
      case "Absolute":
        aggregation = { count_value: { value_count: { field: "value" } } };
        break;
      case "Average":
        aggregation = { avg_value: { avg: { field: "value" } } };
        break;
      case "Sum":
        aggregation = { sum_value: { sum: { field: "value" } } };
        break;
      // case "Percentage":
      // aggregation = {
      //   by_capture_time: {
      //     date_histogram: {
      //       field: "capture_time",
      //       fixed_interval: "1h",
      //       format: "strict_date_time"
      //     },
      //     aggs: {
      //       entry_count: {
      //         filter: { term: { "analytic_type.keyword": "ENTRY" } },
      //         aggs: { sum_value: { sum: { field: "value" } } }
      //       },
      //       exit_count: {
      //         filter: { term: { "analytic_type.keyword": "EXIT" } },
      //         aggs: { sum_value: { sum: { field: "value" } } }
      //       },
      //       entry_percentage: {
      //         bucket_script: {
      //           buckets_path: {
      //             entry: "entry_count>sum_value",
      //             exit: "exit_count>sum_value"
      //           },
      //           script:
      //             "params.entry + params.exit > 0 ? (params.entry * 100.0) / (params.entry + params.exit) : 0"
      //         }
      //       },
      //       exit_percentage: {
      //         bucket_script: {
      //           buckets_path: {
      //             entry: "entry_count>sum_value",
      //             exit: "exit_count>sum_value"
      //           },
      //           script:
      //             "params.entry + params.exit > 0 ? (params.exit * 100.0) / (params.entry + params.exit) : 0"
      //         }
      //       }
      //     }
      //   }
      // };
      // break;
      default:
        aggregation = { sum_value: { sum: { field: "value" } } };
    }

    if (parsedQuery.aggs?.by_capture_time?.aggs?.entry_count) {
      parsedQuery.aggs.by_capture_time.aggs.entry_count.aggs = {
        ...parsedQuery.aggs.by_capture_time.aggs.entry_count.aggs,
        ...aggregation
      };
    }

    if (parsedQuery.aggs?.by_capture_time?.aggs?.exit_count) {
      parsedQuery.aggs.by_capture_time.aggs.exit_count.aggs = {
        ...parsedQuery.aggs.by_capture_time.aggs.exit_count.aggs,
        ...aggregation
      };
    }

    // ✅ Apply dynamic sizes recursively
    const estimatedVolume =
      DATA_VOLUME_ESTIMATES[filter?.frequency || "1d"] || 1000;

    this.applyDynamicAggSizes(parsedQuery.aggs, filter?.frequency || "1d", estimatedVolume);

    return parsedQuery;
  }


  async AnalyticStudentFootfallParsedQuery(filter: any, parsedQuery: any, yLabel: string) {
    const {
      filter: timeFilterArray,
      analytic: {
        Slots: analyticSlot,
        Classes: analyticClasses,
        locations: analyticLocations,
        client_role: analyticClientRole,
        admin_id: analyticClientAdminId
      }
    } = filter;

    const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // ✅ Update filters inside parsedQuery
    if (parsedQuery?.query?.bool?.filter && Array.isArray(parsedQuery.query.bool.filter)) {
      parsedQuery.query.bool.filter.forEach(filterItem => {
        if (filterItem.range?.capture_time) {
          filterItem.range.capture_time.gte = from;
          filterItem.range.capture_time.lte = to;
        }
        if (filterItem.terms?.["camera_detail.location_id.keyword"]) {
          filterItem.terms["camera_detail.location_id.keyword"] = analyticLocations;
        }
        if (filterItem.term?.["camera_detail.admin_client_id.keyword"] !== undefined) {
          filterItem.term["camera_detail.admin_client_id.keyword"] = analyticClientAdminId;
        }
      });
    }

    // ✅ Apply class filter
    if (analyticClasses?.length > 0) {
      parsedQuery.query.bool.filter.push({
        terms: { "class_name.keyword": analyticClasses }
      });
    }

    // ✅ Apply slot filter
    if (analyticSlot) {
      let slotScript = "";
      if (analyticSlot === "Morning") {
        slotScript = "doc['capture_time'].value.getHour() >= 2 && doc['capture_time'].value.getHour() < 11";
      } else if (analyticSlot === "Evening") {
        slotScript = "doc['capture_time'].value.getHour() >= 10 && doc['capture_time'].value.getHour() < 19";
      } else if (analyticSlot === "Night") {
        slotScript = "(doc['capture_time'].value.getHour() >= 18 || doc['capture_time'].value.getHour() < 3)";
      }

      if (slotScript) {
        parsedQuery.query.bool.filter.push({
          script: { script: { source: slotScript } }
        });
      }
    }

    // ✅ Dynamic aggregation based on yLabel
    let subAgg: any = {};
    switch (yLabel) {
      case "Absolute":
        subAgg = { count_value: { value_count: { field: "value" } } };
        break;
      case "Average":
        subAgg = { avg_value: { avg: { field: "value" } } };
        break;
      case "Sum":
        subAgg = { sum_value: { sum: { field: "value" } } };
        break;
      case "Percentage":
        subAgg = {
          sum_value: { sum: { field: "value" } },
          total_count: { value_count: { field: "value" } },
          percentage: {
            bucket_script: {
              buckets_path: { sum_value: "sum_value", total: "total_count" },
              script: "params.total > 0 ? (params.sum_value / params.total) * 100 : 0"
            }
          }
        };
        break;
      default:
        subAgg = { sum_value: { sum: { field: "value" } } };
    }

    // ✅ Put subAgg inside by_capture_time
    if (!parsedQuery.aggs) parsedQuery.aggs = {};
    if (!parsedQuery.aggs.by_capture_time) {
      parsedQuery.aggs.by_capture_time = {
        date_histogram: {
          field: "capture_time",
          fixed_interval: "1h",
          format: "strict_date_time"
        },
        aggs: {}
      };
    }

    parsedQuery.aggs.by_capture_time.aggs = {
      ...parsedQuery.aggs.by_capture_time.aggs,
      ...subAgg
    };

    // ✅ Apply dynamic size to any nested terms aggregations if they exist
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency]; // your predefined volume map
    if (parsedQuery.aggs) {
      this.applyDynamicAggSizes(parsedQuery.aggs, frequency, estimatedVolume);
    }

    return parsedQuery;
  }

  // -----------------------analytic data section --------------------------

  async getEntryExits(filter: any, parsedQuery: any, yLabel: any) {
    // const {
    //   filter: timeFilterArray,
    //   event: {
    //     camera_details: eventCameraDetails,
    //     locations: eventLocations,
    //   },
    //   analytic: {
    //     group: analyticGroup,
    //     Slot: analyticSlot,
    //     Classes: analyticClasses,
    //     camera_details: analyticCameraDetails,
    //     locations: analyticLocations,
    //     client_role: analyticClientRole,
    //     admin_id: analyticClientAdminId
    //   }
    // } = filter;

    // const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // ✅ Build parsed query with dynamic sizes
    let NewQuery = await this.AnalyticEnteryExitsParsedQuery(filter, parsedQuery, yLabel);

    // ✅ Elasticsearch call
    let response = await this.elasticsearchService.search(NewQuery);

    return response;
  }
  async getStudentFootfall(filter: any, parsedQuery: any, yLabel: any) {
    // const {
    //   filter: timeFilterArray,
    //   analytic: {
    //     group: analyticGroup,
    //     Slot: analyticSlot,
    //     Classes: analyticClasses,
    //     camera_details: analyticCameraDetails,
    //     locations: analyticLocations,
    //     client_admin_id: analyticClientAdminId
    //   }
    // } = filter;

    // const { gte: from, lte: to } = timeFilterArray?.[0]?.range?.capture_time || {};

    // ✅ Build parsed query with dynamic aggregation and filters
    let NewQuery = await this.AnalyticStudentFootfallParsedQuery(filter, parsedQuery, yLabel);

    // ✅ Apply dynamic size at top level if you have a terms aggregation in the query
    const frequency = filter?.frequency || "1d";
    const estimatedVolume = DATA_VOLUME_ESTIMATES[frequency];
    if (NewQuery.aggs) {
      this.applyDynamicAggSizes(NewQuery.aggs, frequency, estimatedVolume);
    }

    // ✅ Call Elasticsearch
    let response = await this.elasticsearchService.search(NewQuery);

    return response;
  }

  async getLatestCameraStats1(cameraId: string): Promise<{ previous_avg_dwell_time: number; previous_total_person: number }> {
    try {
      const exists = await this.elasticsearchService.indices.exists({ index: 'person_distribution' });
      if (!exists) return { previous_avg_dwell_time: 0, previous_total_person: 0 };

      const response = await this.elasticsearchService.search({
        index: 'person_distribution',
        size: 1,
        sort: [{ timestamp: { order: 'desc' } }],
        query: {
          bool: {
            filter: [{ term: { 'camera_id': cameraId } }],
          },
        },
      });

      const hits = response?.hits?.hits || [];
      if (hits.length > 0) {
        const doc = hits[0]._source as any;
        let avgDwellTime = Number(doc.avg_dwell_time) || 0;
        if (avgDwellTime === 0 && doc.person_data?.length > 0) {
          const sum = doc.person_data.reduce((acc: number, p: any) => acc + (Number(p.dwell_time) || 0), 0);
          avgDwellTime = sum / doc.person_data.length;
        }
        return {
          previous_avg_dwell_time: avgDwellTime,
          previous_total_person: Number(doc.total_person) || 0,
        };
      }
      return { previous_avg_dwell_time: 0, previous_total_person: 0 };
    } catch (error: any) {
      console.log(`Error fetching latest stats for camera ${cameraId}:`, error?.message || error);
      return { previous_avg_dwell_time: 0, previous_total_person: 0 };
    }
  }



  async getCamerasByClientId(
    client_id: string,
    page = 1,
    limit = 10,
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      const filters: any[] = [];

      if (client_id?.trim()) {
        filters.push({ term: { 'client_id': client_id } });
      }
      if (fromDate || toDate) {
        const range: Record<string, string> = {};
        if (fromDate) range.gte = fromDate;
        if (toDate) range.lte = toDate;
        filters.push({ range: { timestamp: range } });
      }

      const query =
        filters.length > 0 ? { bool: { filter: filters } } : { match_all: {} };

      const from = (page - 1) * limit;

      // Use collapse to get only the latest record per unique camera (by timestamp)
      const response = await this.elasticsearchService.search({
        index: 'camera_status',
        from,
        size: limit,
        query: query as any,
        sort: [{ timestamp: { order: 'desc' } }],
        collapse: {
          field: 'camera_id',
        },
        aggs: {
          unique_cameras_count: {
            cardinality: {
              field: 'camera_id',
            },
          },
        },
      });

      const hits = response?.hits?.hits ?? [];
      // Use cardinality for accurate count of unique cameras
      const agg = response?.aggregations?.unique_cameras_count as
        | { value?: number }
        | undefined;
      const totalCount = agg?.value ?? 0;

      return {
        response: hits.map((hit: any) => hit._source),
        totalCount,
        page,
        limit,
        hasMore: from + hits.length < totalCount,
      };
    } catch (error: any) {
      console.log(`Error fetching cameras by client id: ${error?.message || error}`);
      throw error;
    }
  }

  async getCamerasByLocationName(
    client_id: string,
    page = 1,
    limit = 10,
    location_name?: string,
  ) {
    try {
      const filters: any[] = [];

      if (client_id?.trim()) {
        filters.push({ term: { client_id } });
      }

      // Search by location_name as user types (prefix / search-as-you-type)
      if (location_name?.trim()) {
        filters.push({
          match_phrase_prefix: {
            location_name: {
              query: location_name,
              max_expansions: 50,
            },
          },
        });
      }

      const query =
        filters.length > 0 ? { bool: { filter: filters } } : { match_all: {} };

      const from = (page - 1) * limit;

      const response = await this.elasticsearchService.search({
        index: 'camera_status',
        from,
        size: limit,
        query: query as any,
        sort: [{ timestamp: { order: 'desc' } }],
        collapse: {
          field: 'camera_id',
        },
        aggs: {
          unique_cameras_count: {
            cardinality: {
              field: 'camera_id',
            },
          },
        },
      });

      const hits = response?.hits?.hits ?? [];
      const agg = response?.aggregations?.unique_cameras_count as
        | { value?: number }
        | undefined;
      const totalCount = agg?.value ?? 0;

      return {
        response: hits.map((hit: any) => hit._source),
        totalCount,
        page,
        limit,
        hasMore: from + hits.length < totalCount,
      };
    } catch (error: any) {
      console.log(
        `Error fetching cameras by location name: ${error?.message || error}`,
      );
      throw error;
    }
  }

  async getCameraByCameraId(
    camera_id: string,
    page = 1,
    limit = 10,
    fromDate?: string,
    toDate?: string,
  ) {
    try {
      const filters: any[] = [
        { term: { 'camera_id': camera_id } },
      ];

      // Default to last 7 days if no date range provided
      const range: Record<string, string> = {};
      if (fromDate) {
        range.gte = fromDate;
      } else {
        range.gte = 'now-7d';
      }
      if (toDate) {
        range.lte = toDate;
      } else {
        range.lte = 'now';
      }
      filters.push({ range: { timestamp: range } });

      const from = (page - 1) * limit;
      const response = await this.elasticsearchService.search({
        index: 'camera_status',
        from,
        size: limit,
        query: {
          bool: {
            filter: filters,
          },
        },
        sort: [{ timestamp: { order: 'desc' } }],
      });

      const hits = response?.hits?.hits ?? [];
      const totalCount =
        typeof response?.hits?.total === 'number'
          ? response.hits.total
          : response?.hits?.total?.value ?? 0;

      return {
        response: hits.map((hit: any) => hit._source),
        totalCount,
        page,
        limit,
        hasMore: from + hits.length < totalCount,
      };
    } catch (error: any) {
      console.log(
        `Error fetching camera by camera id: ${error?.message || error}`,
      );
      return { response: [], totalCount: 0, page, limit, hasMore: false };
    }
  }

  async getStaffSummaryCards(params: {
    client_id: string;
    from?: string;
    to?: string;
  }) {
    try {
      this.resetPeakStoreIfNewDay();
      const mustQuery: any[] = [{ term: { client_id: params.client_id } }];

      // const dateRange = {
      //   min: params.from || 'now/d',
      //   max: params.to || 'now',
      // };
      const dateRange = {
        min: '2026-02-24',
        max: '2026-02-25',
      };
      const dateFilter = [
        { range: { timestamp: { gte: dateRange.min, lte: dateRange.max } } },
      ];

      // Create a unique key for this client and date range
      const peakStoreKey = `staff_peak_${params.client_id}_${dateRange.min}_${dateRange.max}`;

      // Get latest entry for each camera with current timestamp
      const latestByCameraResponse = await this.elasticsearchService.search({
        index: 'people_distribution',
        size: 1000,
        sort: [{ timestamp: { order: 'desc' } }],
        _source: ['person_data', 'timestamp', 'camera_id', 'staff_avg_dwell_time'],
        collapse: { field: 'camera_id' },
        query: {
          bool: {
            must: mustQuery,
            filter: dateFilter,
          },
        } as any,
      });

      const latestHits = (latestByCameraResponse?.hits?.hits ?? []) as any[];
      const currentStudentIds = new Set<string>();
      let latestTimestamp: string | null = null;
      let totalAvgDwellTime = 0;
      let maxDwellTime = 0;
      let cameraCount = 0;
      const dwellTimeArray: number[] = [];

      for (const hit of latestHits) {
        const personData = hit._source?.person_data ?? [];
        const hitTimestamp = hit._source?.timestamp;
        const avgDwellTime = Number(hit._source?.staff_avg_dwell_time) || 0;

        dwellTimeArray.push(avgDwellTime);

        // Track the most recent timestamp
        if (hitTimestamp && (!latestTimestamp || new Date(hitTimestamp) > new Date(latestTimestamp))) {
          latestTimestamp = hitTimestamp;
        }

        // Add all student IDs from this camera's latest entry
        for (const p of personData) {
          if (p?.person_type === 'staff' && p?.person_id) {
            currentStudentIds.add(p.person_id);
          }
        }

        // Sum up avg_dwell_time from each camera
        totalAvgDwellTime += avgDwellTime;
        cameraCount++;
      }

      const currentPresence = currentStudentIds.size;

      // Get stored peak from Map
      const storedPeak = this.peakStore.get(peakStoreKey);

      let peakValue: number;
      let peakTimestamp: string | null;

      if (currentPresence > (storedPeak?.peak ?? 0)) {
        peakValue = currentPresence;
        peakTimestamp = latestTimestamp;
        // Update Map with new peak
        this.peakStore.set(peakStoreKey, {
          peak: currentPresence,
          timestamp: latestTimestamp,
        });
      } else {
        peakValue = storedPeak?.peak ?? currentPresence;
        peakTimestamp = storedPeak?.timestamp ?? latestTimestamp;
      }

      const avgDwellTime = cameraCount > 0 ? totalAvgDwellTime / cameraCount : 0;
      maxDwellTime = Math.max(...dwellTimeArray, 0);

      // Format dwell time labels
      let avgDwellTimeLabel = '';
      let maxDwellTimeLabel = '';

      if (avgDwellTime > 60) {
        avgDwellTimeLabel = `${parseFloat((avgDwellTime / 60).toFixed(2))} min`;
      } else {
        avgDwellTimeLabel = `${parseFloat(avgDwellTime.toFixed(2))} sec`;
      }

      if (maxDwellTime > 60) {
        maxDwellTimeLabel = `${parseFloat((maxDwellTime / 60).toFixed(2))} min`;
      } else {
        maxDwellTimeLabel = `${parseFloat(maxDwellTime.toFixed(2))} sec`;
      }

      let peakTimeLabel = 'today';
      if (peakValue > 0 && peakTimestamp) {
        const date = new Date(peakTimestamp);

        // Convert to IST
        const istDate = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));

        peakTimeLabel = `at ${istDate.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        })}`;
      }

      const isCustomRange = Boolean(params.from && params.to);
      const periodLabel = isCustomRange ? 'in period' : 'Today';

      return [
        {
          title: 'Current Presence',
          value: currentPresence.toString(),
          subtitle: 'staff across location',
        },
        {
          title: `Peak ${periodLabel}`,
          value: Math.round(Number(peakValue) || 0).toString(),
          subtitle: 'till now',
        },
        {
          title: 'Avg Dwell Time',
          value: avgDwellTimeLabel,
          subtitle: 'per staff',
        },
        {
          title: 'Peak Dwell Time',
          value: maxDwellTimeLabel,
          subtitle: `maximum ${periodLabel.toLowerCase()}`,
        },
      ];
    } catch (error: any) {
      console.log(`Error fetching student staff summary cards: ${error}`);
      throw error;
    }
  }

  async getStudentSummaryCards(params: {
    client_id: string;
    from?: string;
    to?: string;
  }) {
    try {
      this.resetPeakStoreIfNewDay();
      const mustQuery: any[] = [{ term: { client_id: params.client_id } }];

      const dateRange1 = {
        min: params.from || 'now/d',
        max: params.to || 'now',
      };
      console.log('dateRange=========================>', JSON.stringify(dateRange1));
      const dateRange = {
        min: '2026-02-24',
        max: '2026-02-25',
      };
      const dateFilter = [
        { range: { timestamp: { gte: dateRange.min, lte: dateRange.max } } },
      ];

      // Create a unique key for this client and date range
      const peakStoreKey = `student_peak_${params.client_id}_${dateRange.min}_${dateRange.max}`;

      // Get latest entry for each camera with current timestamp
      const latestByCameraResponse = await this.elasticsearchService.search({
        index: 'people_distribution',
        size: 1000,
        sort: [{ timestamp: { order: 'desc' } }],
        _source: ['person_data', 'timestamp', 'camera_id', 'avg_dwell_time'],
        collapse: { field: 'camera_id' },
        query: {
          bool: {
            must: mustQuery,
            filter: dateFilter,
          },
        } as any,
      });

      const latestHits = (latestByCameraResponse?.hits?.hits ?? []) as any[];
      const currentStudentIds = new Set<string>();
      let latestTimestamp: string | null = null;
      let totalAvgDwellTime = 0;
      let maxDwellTime = 0;
      let cameraCount = 0;
      const dwellTimeArray: number[] = [];

      for (const hit of latestHits) {
        const personData = hit._source?.person_data ?? [];
        const hitTimestamp = hit._source?.timestamp;
        const avgDwellTime = Number(hit._source?.avg_dwell_time) || 0;

        dwellTimeArray.push(avgDwellTime);

        // Track the most recent timestamp
        if (hitTimestamp && (!latestTimestamp || new Date(hitTimestamp) > new Date(latestTimestamp))) {
          latestTimestamp = hitTimestamp;
        }

        // Add all student IDs from this camera's latest entry
        for (const p of personData) {
          if (p?.person_type === 'student' && p?.person_id) {
            currentStudentIds.add(p.person_id);
          }
        }

        // Sum up avg_dwell_time from each camera
        totalAvgDwellTime += avgDwellTime;
        cameraCount++;
      }

      const currentPresence = currentStudentIds.size;

      // Get stored peak from Map
      const storedPeak = this.peakStore.get(peakStoreKey);

      let peakValue: number;
      let peakTimestamp: string | null;

      if (currentPresence > (storedPeak?.peak ?? 0)) {
        peakValue = currentPresence;
        peakTimestamp = latestTimestamp;
        // Update Map with new peak
        this.peakStore.set(peakStoreKey, {
          peak: currentPresence,
          timestamp: latestTimestamp,
        });
      } else {
        peakValue = storedPeak?.peak ?? currentPresence;
        peakTimestamp = storedPeak?.timestamp ?? latestTimestamp;
      }

      const avgDwellTime = cameraCount > 0 ? totalAvgDwellTime / cameraCount : 0;
      maxDwellTime = Math.max(...dwellTimeArray, 0);

      // Format dwell time labels
      let avgDwellTimeLabel = '';
      let maxDwellTimeLabel = '';

      if (avgDwellTime > 60) {
        avgDwellTimeLabel = `${parseFloat((avgDwellTime / 60).toFixed(2))} min`;
      } else {
        avgDwellTimeLabel = `${parseFloat(avgDwellTime.toFixed(2))} sec`;
      }

      if (maxDwellTime > 60) {
        maxDwellTimeLabel = `${parseFloat((maxDwellTime / 60).toFixed(2))} min`;
      } else {
        maxDwellTimeLabel = `${parseFloat(maxDwellTime.toFixed(2))} sec`;
      }

      let peakTimeLabel = 'today';
      if (peakValue > 0 && peakTimestamp) {
        const date = new Date(peakTimestamp);

        // Convert to IST
        const istDate = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));

        peakTimeLabel = `at ${istDate.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        })}`;
      }

      const isCustomRange = Boolean(params.from && params.to);
      const periodLabel = isCustomRange ? 'in period' : 'Today';

      return [
        {
          title: 'Current Presence',
          value: currentPresence.toString(),
          subtitle: 'students across location',
        },
        {
          title: `Peak ${periodLabel}`,
          value: Math.round(Number(peakValue) || 0).toString(),
          subtitle: 'till now',
        },
        {
          title: 'Avg Dwell Time',
          value: avgDwellTimeLabel,
          subtitle: 'per student',
        },
        {
          title: 'Peak Dwell Time',
          value: maxDwellTimeLabel,
          subtitle: `maximum ${periodLabel.toLowerCase()}`,
        },
      ];
    } catch (error: any) {
      console.log(`Error fetching student summary cards: ${error}`);
      throw error;
    }
  }

  async getStudentAggregatePresence(params: {
    client_id: string;
    from?: string;
    to?: string;
  }) {
    try {
      const mustQuery: any[] = [
        { term: { 'client_id': params.client_id } },
      ];

      const dateFilter =
        params.from && params.to
          ? [
            {
              range: {
                timestamp: {
                  gte: params.from,
                  lte: params.to,
                },
              },
            },
          ]
          : [
            {
              range: {
                timestamp: {
                  gte: 'now/d',
                  lte: 'now',
                },
              },
            },
          ];

      const response = await this.elasticsearchService.search({
        index: 'people_distribution',
        size: 0,
        query: {
          bool: {
            must: mustQuery,
            filter: dateFilter,
          },
        },
        aggs: {
          hourly_presence: {
            date_histogram: {
              field: 'timestamp',
              fixed_interval: '5m',
              time_zone: '+05:30',  // This converts buckets to IST
              min_doc_count: 0,
              extended_bounds: {
                min: params.from || 'now/d',
                max: params.to || 'now',
              },
            },
            aggs: {
              students_in_bucket: {
                nested: { path: 'person_data' },
                aggs: {
                  filter_students: {
                    filter: {
                      term: { 'person_data.person_type': 'student' },
                    },
                    aggs: {
                      unique_count: {
                        cardinality: {
                          field: 'person_data.person_id',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const buckets =
        (response?.aggregations as any)?.hourly_presence?.buckets ?? [];

      //console.log('buckets=========================>', JSON.stringify(buckets));

      const studentCountByHour = new Map<number, number>();

      for (const bucket of buckets) {
        // The key_as_string already has +05:30 timezone
        // Parse it as IST
        const istDate = new Date(bucket.key_as_string);
        const istHour = istDate.getHours(); // This will be in IST because of time_zone: '+05:30'

        // Filter for 8AM to 5PM IST
        if (istHour >= 8 && istHour <= 17) {
          const studentCount =
            bucket.students_in_bucket?.filter_students?.unique_count?.value ?? 0;
          studentCountByHour.set(istHour, studentCount);
        }
      }

      const hourSlots = [
        { hour: 8, label: '8AM' },
        { hour: 9, label: '9AM' },
        { hour: 10, label: '10AM' },
        { hour: 11, label: '11AM' },
        { hour: 12, label: '12PM' },
        { hour: 13, label: '1PM' },
        { hour: 14, label: '2PM' },
        { hour: 15, label: '3PM' },
        { hour: 16, label: '4PM' },
        { hour: 17, label: '5PM' },
      ];

      const data = hourSlots.map(({ hour, label }) => ({
        time: label,
        student: studentCountByHour.get(hour) ?? 0,
      }));

      return { response: data };
    } catch (error: any) {
      console.log(`Error fetching student aggregate presence: ${error}`);
      throw error;
    }
  }


  async getStaffAggregatePresence(params: {
    client_id: string;
    from?: string;
    to?: string;
  }) {
    try {
      const mustQuery: any[] = [
        { term: { 'client_id': params.client_id } },
      ];

      const dateFilter =
        params.from && params.to
          ? [
            {
              range: {
                timestamp: {
                  gte: params.from,
                  lte: params.to,
                },
              },
            },
          ]
          : [
            {
              range: {
                timestamp: {
                  gte: 'now/d',
                  lte: 'now',
                },
              },
            },
          ];

      const response = await this.elasticsearchService.search({
        index: 'people_distribution',
        size: 0,
        query: {
          bool: {
            must: mustQuery,
            filter: dateFilter,
          },
        },
        aggs: {
          hourly_presence: {
            date_histogram: {
              field: 'timestamp',
              fixed_interval: '5m',
              time_zone: '+05:30',  // This converts buckets to IST
              min_doc_count: 0,
              extended_bounds: {
                min: params.from || 'now/d',
                max: params.to || 'now',
              },
            },
            aggs: {
              staff_in_bucket: {
                nested: { path: 'person_data' },
                aggs: {
                  filter_staff: {
                    filter: {
                      term: { 'person_data.person_type': 'staff' },
                    },
                    aggs: {
                      unique_count: {
                        cardinality: {
                          field: 'person_data.person_id',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const buckets =
        (response?.aggregations as any)?.hourly_presence?.buckets ?? [];

      const staffCountByHour = new Map<number, number>();
      for (const bucket of buckets) {
        // The key_as_string already has +05:30 timezone
        // Parse it as IST
        const istDate = new Date(bucket.key_as_string);
        const istHour = istDate.getHours(); // This will be in IST because of time_zone: '+05:30'

        // Filter for 8AM to 5PM IST
        if (istHour >= 8 && istHour <= 17) {
          const staffCount =
            bucket.staff_in_bucket?.filter_staff?.unique_count?.value ?? 0;
          staffCountByHour.set(istHour, staffCount);
        }
      }

      const hourSlots = [
        { hour: 8, label: '8AM' },
        { hour: 9, label: '9AM' },
        { hour: 10, label: '10AM' },
        { hour: 11, label: '11AM' },
        { hour: 12, label: '12PM' },
        { hour: 13, label: '1PM' },
        { hour: 14, label: '2PM' },
        { hour: 15, label: '3PM' },
        { hour: 16, label: '4PM' },
        { hour: 17, label: '5PM' },
      ];

      const data = hourSlots.map(({ hour, label }) => ({
        time: label,
        staff: staffCountByHour.get(hour) ?? 0,
      }));

      return { response: data };
    } catch (error: any) {
      console.log(`Error fetching staff aggregate presence: ${error}`);
      throw error;
    }
  }

}
