export const fileTools = [
    {
        type: 'function',
        function: {
            name: 'read_file',
            description: 'Read the contents of a file in the workspace',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Relative path to the file from workspace root'
                    },
                    startLine: {
                        type: 'number',
                        description: 'Optional: Start line number (1-indexed)'
                    },
                    endLine: {
                        type: 'number',
                        description: 'Optional: End line number (1-indexed)'
                    }
                },
                required: ['path']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'create_file',
            description: 'Create a new file with specified content',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Relative path for the new file'
                    },
                    content: {
                        type: 'string',
                        description: 'The content to write to the file'
                    }
                },
                required: ['path', 'content']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'edit_file',
            description: 'Edit an existing file by replacing specific content',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Relative path to the file to edit'
                    },
                    search: {
                        type: 'string',
                        description: 'Text to search for (exact match or regex)'
                    },
                    replace: {
                        type: 'string',
                        description: 'Text to replace with'
                    },
                    description: {
                        type: 'string',
                        description: 'Brief description of the change for user approval'
                    }
                },
                required: ['path', 'search', 'replace', 'description']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'replace_file',
            description: 'Completely replace a file with new content',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Relative path to the file'
                    },
                    content: {
                        type: 'string',
                        description: 'Complete new content for the file'
                    },
                    description: {
                        type: 'string',
                        description: 'Description of changes for user approval'
                    }
                },
                required: ['path', 'content', 'description']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'list_directory',
            description: 'List contents of a directory',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Directory path to list (relative to workspace root)'
                    }
                },
                required: ['path']
            }
        }
    }
];
