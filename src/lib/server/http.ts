export function hasMediaType(request: Request, expectedMediaType: string): boolean {
	const contentType = request.headers.get('content-type');
	if (!contentType) return false;
	return contentType.split(';', 1)[0].trim().toLowerCase() === expectedMediaType.toLowerCase();
}
