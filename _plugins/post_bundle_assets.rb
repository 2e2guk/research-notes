# frozen_string_literal: true

module ResearchNotes
  # Keep attachments beside their post in the source, and publish them as raw files.
  class PostBundleFile < Jekyll::StaticFile
    def initialize(site, source_path, output_path)
      super(site, site.source, File.dirname(output_path), File.basename(output_path))
      @source_path = source_path
    end

    def path
      @source_path
    end
  end

  class PostBundleAssets < Jekyll::Generator
    priority :lowest

    ASSET_FOLDERS = %w[images code files].freeze

    def generate(site)
      destinations = output_destinations(site)

      site.posts.docs.each do |post|
        bundle_name = File.basename(post.path, File.extname(post.path))
        next unless bundle_name.match?(/\A\d{4}-\d{2}-\d{2}-.+\z/)
        next unless post.relative_path == "_posts/#{bundle_name}/#{File.basename(post.path)}"

        posts_dir = File.join(site.source, "_posts")
        bundle_dir = File.join(posts_dir, bundle_name)
        next if File.symlink?(posts_dir) || File.symlink?(bundle_dir) || File.symlink?(post.path)

        post.data["asset_dir"] = "/assets/posts/#{bundle_name}"

        ASSET_FOLDERS.each do |folder|
          each_asset(File.join(bundle_dir, folder)) do |source_path|
            relative_path = source_path.delete_prefix("#{bundle_dir}/")
            output_path = "#{post.data['asset_dir']}/#{relative_path}"
            asset = PostBundleFile.new(site, source_path, output_path)
            destination = File.expand_path(asset.destination(site.dest))
            collision = destinations.find do |existing, _source|
              existing == destination || existing.start_with?("#{destination}/") ||
                destination.start_with?("#{existing}/")
            end

            if collision
              raise Jekyll::Errors::FatalException,
                    "Post bundle asset #{source_path} conflicts with #{collision.last} at #{output_path}"
            end

            destinations[destination] = source_path
            site.static_files << asset
          end
        end
      end
    end

    private

    def output_destinations(site)
      documents = site.collections.values.flat_map(&:docs)
      (site.static_files + site.pages + documents).each_with_object({}) do |item, outputs|
        next if item.respond_to?(:write?) && !item.write?

        outputs[File.expand_path(item.destination(site.dest))] = item.path
      end
    end

    def each_asset(directory, &block)
      return if File.symlink?(directory) || !File.directory?(directory)

      Dir.children(directory).sort.each do |name|
        next if name.start_with?(".")

        path = File.join(directory, name)
        next if File.symlink?(path)

        if File.directory?(path)
          each_asset(path, &block)
        elsif File.file?(path)
          yield path
        end
      end
    end
  end
end
