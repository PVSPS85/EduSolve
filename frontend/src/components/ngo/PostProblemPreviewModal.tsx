import React from 'react';
import { Project } from '../../types';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import FeedPost from '../feed/FeedPost';

export interface PostProblemPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  previewProjectObj: Project;
}

export default function PostProblemPreviewModal({
  isOpen,
  onClose,
  previewProjectObj,
}: PostProblemPreviewModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Visual Project Feed Preview"
      description="This is how professionals will see your problem brief in the shared feed."
      maxWidth="lg"
    >
      <div className="text-left -mt-2 space-y-4">
        <FeedPost
          project={previewProjectObj}
          userRole="student"
          onSelectProject={() => {}}
        />

        <div className="pt-3 border-t border-[#E5E7EB] flex justify-end gap-2">
          <Button variant="outline-subtle" size="sm" onClick={onClose}>
            Back to Form
          </Button>
        </div>
      </div>
    </Modal>
  );
}
