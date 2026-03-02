export function formatTimeToAMPM(dateString: string): string {
    const date = new Date(dateString);
    const options: Intl.DateTimeFormatOptions = {
        hour: 'numeric',     // 'numeric' or '2-digit'
        minute: 'numeric',   // 'numeric' or '2-digit'
        hour12: true         // true for AM/PM format
    };
    return date.toLocaleString('en-US', options);
}

export function createDateTime(time: string): Date {
    const today = new Date();
    // Split the time into hours and minutes from 24-hour format (HH:mm)
    const [hours, minutes] = time.split(':').map(Number); // Split "23:15" into hours and minutes

    // Set the hours and minutes for today's date
    today.setHours(hours, minutes, 0, 0);
    return today;
}



