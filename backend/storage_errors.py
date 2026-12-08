"""Safe public errors for persistence operations that must not report success."""


class StorageOperationError(RuntimeError):
    pass
