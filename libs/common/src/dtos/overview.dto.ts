import { Expose } from 'class-transformer';

export class OverviewResponseDto {
  @Expose()
  desk_utilization: JSON;
  @Expose()
  entry_exit: JSON;
  @Expose()
  event_analysis: JSON;
  @Expose()
  event_camera_wise: JSON;
  @Expose()
  event_wise: JSON;
  @Expose()
  no_of_event_counts: JSON;
  @Expose()
  resource_utilization: JSON;
  @Expose()
  slot_wise: JSON;
  @Expose()
  workforce_efficiency: JSON;
  @Expose()
  workplace_area_utilization: JSON;
  @Expose()
  zone_efficiency: JSON;
  @Expose()
  camera_violations_timeseries: JSON;
  @Expose()
  events_data: JSON;
  @Expose()
  classes_data: JSON;
}
